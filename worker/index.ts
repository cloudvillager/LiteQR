const SESSION_COOKIE_NAME = 'liteqr_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30 // 30 days
const KV_STORE_KEY = 'liteqr:store:v1'
const MAX_BODY_BYTES = 2 * 1024 * 1024 // 2 MB
const MAX_TEMPLATES = 200
const LOGIN_MAX_ATTEMPTS = 10
const LOGIN_WINDOW_SECONDS = 60 * 10 // 10 minutes

interface LoginRateLimitRecord {
  count: number
  resetAt: number
}

interface StoredCloudTemplates {
  schemaVersion: 1
  templates: unknown[]
  defaultTemplateId: string | null
  hiddenBuiltinIds?: string[]
  updatedAt: number
}

interface SessionPayload {
  v: 1
  exp: number
  nonce: string
}

function applySecurityHeaders(headers: Headers): void {
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Referrer-Policy', 'no-referrer')
}

function jsonResponse(data: unknown, status = 200, extraHeaders: HeadersInit = {}): Response {
  const headers = new Headers(extraHeaders)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  applySecurityHeaders(headers)
  return new Response(JSON.stringify(data), { status, headers })
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4)
    const binary = atob(padded)
    const out = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i)
    }
    return out
  } catch {
    return null
  }
}

async function constantTimeEqualString(provided: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder()
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ])
  return crypto.subtle.timingSafeEqual(providedHash, expectedHash)
}

function getSigningSecret(env: Env): string {
  return `liteqr-session-key-v1:${env.ACCESS_PASSWORD ?? ''}`
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  const keyData = new TextEncoder().encode(secret)
  return crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
}

async function createSessionToken(env: Env): Promise<string> {
  const payload: SessionPayload = {
    v: 1,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
    nonce: crypto.randomUUID(),
  }
  const encodedPayload = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)))
  const key = await getHmacKey(getSigningSecret(env))
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encodedPayload))
  const encodedSig = base64UrlEncode(new Uint8Array(sigBuf))
  return `${encodedPayload}.${encodedSig}`
}

async function verifySessionToken(token: string | null, env: Env): Promise<boolean> {
  if (!token || !env.ACCESS_PASSWORD) return false
  const parts = token.split('.')
  if (parts.length !== 2) return false
  const [encodedPayload, encodedSig] = parts

  const providedSig = base64UrlDecode(encodedSig)
  if (!providedSig || providedSig.byteLength !== 32) return false

  const key = await getHmacKey(getSigningSecret(env))
  const expectedSigBuf = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(encodedPayload),
  )

  if (!crypto.subtle.timingSafeEqual(providedSig, expectedSigBuf)) {
    return false
  }

  const payloadBytes = base64UrlDecode(encodedPayload)
  if (!payloadBytes) return false

  try {
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as Partial<SessionPayload>
    return payload.v === 1 && typeof payload.exp === 'number' && payload.exp > Date.now()
  } catch {
    return false
  }
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie')
  if (!header) return null
  const pairs = header.split(';')
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=')
    if (eqIdx === -1) continue
    const k = pair.slice(0, eqIdx).trim()
    if (k === name) {
      try {
        return decodeURIComponent(pair.slice(eqIdx + 1).trim())
      } catch {
        return null
      }
    }
  }
  return null
}

function buildSessionCookie(token: string, requestUrl: URL, maxAge = SESSION_TTL_SECONDS): string {
  const secure = requestUrl.protocol === 'https:' ? '; Secure' : ''
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

async function readBoundedJson<T>(request: Request): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const contentLength = Number.parseInt(request.headers.get('Content-Length') || '0', 10)
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: '请求体过大' }
  }

  const reader = request.body?.getReader()
  if (!reader) {
    return { ok: false, status: 400, error: '请求体为空' }
  }

  const chunks: Uint8Array[] = []
  let totalBytes = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      totalBytes += value.byteLength
      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel()
        return { ok: false, status: 413, error: '请求体超出 2MB 限制' }
      }
      chunks.push(value)
    }
  }

  const merged = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }

  try {
    const text = new TextDecoder().decode(merged)
    const data = JSON.parse(text) as T
    return { ok: true, data }
  } catch {
    return { ok: false, status: 400, error: '无效的 JSON 格式' }
  }
}

async function getRateLimitKey(request: Request): Promise<string> {
  // Trust only Cloudflare's edge-set CF-Connecting-IP; do not trust spoofable X-Forwarded-For
  const ip = request.headers.get('CF-Connecting-IP')?.trim() || 'local'
  const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`liteqr-rl:${ip}`))
  const hex = Array.from(new Uint8Array(hashBuf).slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return `liteqr:rl:${hex}`
}

function isSameOriginAllowed(request: Request, url: URL): boolean {
  const origin = request.headers.get('Origin')
  if (!origin) return true
  return origin === url.origin
}

async function handleApiRequest(request: Request, env: Env, url: URL): Promise<Response> {
  const { pathname } = url
  const method = request.method.toUpperCase()
  const configured = Boolean(env.ACCESS_PASSWORD && env.ACCESS_PASSWORD.trim().length > 0)

  // Enforce same-origin check on state-changing requests (defense-in-depth against CSRF)
  if (method !== 'GET' && method !== 'HEAD' && !isSameOriginAllowed(request, url)) {
    return jsonResponse({ error: '禁止跨站请求' }, 403)
  }

  // GET /api/auth/status
  if (pathname === '/api/auth/status' && method === 'GET') {
    if (!configured) {
      return jsonResponse({
        mode: 'cloud',
        configured: false,
        authenticated: false,
        error: '尚未在 Cloudflare Secrets（或本地 .dev.vars）中配置 ACCESS_PASSWORD',
      })
    }

    const token = readCookie(request, SESSION_COOKIE_NAME)
    const authenticated = await verifySessionToken(token, env)
    return jsonResponse({
      mode: 'cloud',
      configured: true,
      authenticated,
    })
  }

  // POST /api/auth/login
  if (pathname === '/api/auth/login' && method === 'POST') {
    if (!configured || !env.ACCESS_PASSWORD) {
      return jsonResponse({ error: '服务端尚未配置 ACCESS_PASSWORD' }, 503)
    }

    const rlKey = env.TEMPLATES_KV ? await getRateLimitKey(request) : null
    let rlRecord: LoginRateLimitRecord | null = null

    if (rlKey && env.TEMPLATES_KV) {
      rlRecord = await env.TEMPLATES_KV.get<LoginRateLimitRecord>(rlKey, 'json')
      if (rlRecord && rlRecord.count >= LOGIN_MAX_ATTEMPTS && rlRecord.resetAt > Date.now()) {
        const waitMinutes = Math.max(1, Math.ceil((rlRecord.resetAt - Date.now()) / 60_000))
        const retryAfter = Math.max(1, Math.ceil((rlRecord.resetAt - Date.now()) / 1000))
        console.log(JSON.stringify({ event: 'auth_login_rate_limited', path: pathname }))
        return jsonResponse(
          {
            authenticated: false,
            error: `密码错误次数过多，请 ${waitMinutes} 分钟后再试`,
          },
          429,
          { 'Retry-After': String(retryAfter) },
        )
      }
    }

    const parsed = await readBoundedJson<{ password?: unknown }>(request)
    if (!parsed.ok) {
      return jsonResponse({ error: parsed.error }, parsed.status)
    }

    const password = typeof parsed.data.password === 'string' ? parsed.data.password : ''
    if (!password) {
      return jsonResponse({ error: '请输入访问密码' }, 400)
    }

    const valid = await constantTimeEqualString(password, env.ACCESS_PASSWORD)
    if (!valid) {
      let remaining: number | null = null
      if (rlKey && env.TEMPLATES_KV) {
        const now = Date.now()
        const isActive = rlRecord !== null && rlRecord.resetAt > now
        const nextCount = isActive && rlRecord ? rlRecord.count + 1 : 1
        const nextResetAt = isActive && rlRecord ? rlRecord.resetAt : now + LOGIN_WINDOW_SECONDS * 1000
        const ttlSeconds = Math.max(60, Math.ceil((nextResetAt - now) / 1000))
        await env.TEMPLATES_KV.put(
          rlKey,
          JSON.stringify({ count: nextCount, resetAt: nextResetAt } satisfies LoginRateLimitRecord),
          { expirationTtl: ttlSeconds },
        )
        remaining = Math.max(0, LOGIN_MAX_ATTEMPTS - nextCount)
      }

      console.log(JSON.stringify({ event: 'auth_login_failed', path: pathname, remaining }))
      const message =
        remaining === 0
          ? `密码错误次数过多，请 ${Math.ceil(LOGIN_WINDOW_SECONDS / 60)} 分钟后再试`
          : remaining !== null && remaining <= 5
            ? `密码不正确，还可尝试 ${remaining} 次`
            : '密码不正确，请重试'
      return jsonResponse({ authenticated: false, error: message }, remaining === 0 ? 429 : 401)
    }

    if (rlKey && env.TEMPLATES_KV && rlRecord) {
      await env.TEMPLATES_KV.delete(rlKey)
    }

    const token = await createSessionToken(env)
    console.log(JSON.stringify({ event: 'auth_login_success', path: pathname }))
    return jsonResponse(
      { authenticated: true },
      200,
      { 'Set-Cookie': buildSessionCookie(token, url) },
    )
  }

  // POST /api/auth/logout
  if (pathname === '/api/auth/logout' && method === 'POST') {
    return jsonResponse(
      { authenticated: false },
      200,
      { 'Set-Cookie': buildSessionCookie('', url, 0) },
    )
  }

  // Protected template routes
  if (pathname === '/api/templates') {
    const token = readCookie(request, SESSION_COOKIE_NAME)
    const authenticated = await verifySessionToken(token, env)
    if (!authenticated) {
      return jsonResponse({ error: '未登录或登录已过期' }, 401)
    }

    if (!env.TEMPLATES_KV) {
      return jsonResponse({ error: '尚未绑定 TEMPLATES_KV 命名空间' }, 500)
    }

    if (method === 'GET') {
      const stored = await env.TEMPLATES_KV.get<StoredCloudTemplates>(KV_STORE_KEY, 'json')
      if (!stored || !Array.isArray(stored.templates)) {
        return jsonResponse({
          templates: [],
          defaultTemplateId: null,
          hiddenBuiltinIds: [],
          updatedAt: null,
        })
      }
      return jsonResponse({
        templates: stored.templates,
        defaultTemplateId: stored.defaultTemplateId ?? null,
        hiddenBuiltinIds: Array.isArray(stored.hiddenBuiltinIds) ? stored.hiddenBuiltinIds : [],
        updatedAt: stored.updatedAt ?? null,
      })
    }

    if (method === 'PUT') {
      const parsed = await readBoundedJson<{
        templates?: unknown
        defaultTemplateId?: unknown
        hiddenBuiltinIds?: unknown
      }>(request)
      if (!parsed.ok) {
        return jsonResponse({ error: parsed.error }, parsed.status)
      }

      if (!Array.isArray(parsed.data.templates)) {
        return jsonResponse({ error: 'templates 必须是数组' }, 400)
      }

      if (parsed.data.templates.length > MAX_TEMPLATES) {
        return jsonResponse({ error: `模板数量不能超过 ${MAX_TEMPLATES} 个` }, 400)
      }

      const hiddenBuiltinIds = Array.isArray(parsed.data.hiddenBuiltinIds)
        ? parsed.data.hiddenBuiltinIds.filter((id): id is string => typeof id === 'string')
        : []

      const payload: StoredCloudTemplates = {
        schemaVersion: 1,
        templates: parsed.data.templates,
        defaultTemplateId:
          typeof parsed.data.defaultTemplateId === 'string'
            ? parsed.data.defaultTemplateId
            : null,
        hiddenBuiltinIds,
        updatedAt: Date.now(),
      }

      await env.TEMPLATES_KV.put(KV_STORE_KEY, JSON.stringify(payload))
      console.log(
        JSON.stringify({
          event: 'templates_saved',
          count: payload.templates.length,
        }),
      )
      return jsonResponse({ ok: true, updatedAt: payload.updatedAt })
    }

    return jsonResponse({ error: 'Method Not Allowed' }, 405)
  }

  return jsonResponse({ error: 'Not Found' }, 404)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, url)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        console.error(
          JSON.stringify({
            event: 'api_unhandled_error',
            method: request.method,
            path: url.pathname,
            error: message,
          }),
        )
        return jsonResponse({ error: '服务器内部错误' }, 500)
      }
    }

    if (env.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request)
      const headers = new Headers(assetResponse.headers)
      applySecurityHeaders(headers)
      return new Response(assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      })
    }

    return new Response('Not Found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
