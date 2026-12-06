import type { LabelTemplate } from '@/types/template'

export interface AuthStatusResponse {
  mode: 'cloud' | 'local'
  configured: boolean
  authenticated: boolean
  error?: string
}

export interface CloudTemplatesPayload {
  templates: LabelTemplate[]
  defaultTemplateId: string | null
  hiddenBuiltinIds: string[]
  updatedAt: number | null
}

export class AuthExpiredError extends Error {
  constructor(message = '登录已过期，请重新登录') {
    super(message)
    this.name = 'AuthExpiredError'
  }
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  try {
    const res = await fetch('/api/auth/status', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })

    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      // Plain static host (e.g., Nginx without Worker API) -> graceful local fallback
      return { mode: 'local', configured: false, authenticated: true }
    }

    const data = (await res.json()) as Partial<AuthStatusResponse>
    if (data.mode !== 'cloud') {
      return { mode: 'local', configured: false, authenticated: true }
    }

    return {
      mode: 'cloud',
      configured: Boolean(data.configured),
      authenticated: Boolean(data.authenticated),
      error: data.error,
    }
  } catch {
    return { mode: 'local', configured: false, authenticated: true }
  }
}

export async function loginWithPassword(password: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ password }),
  })

  const data = (await res.json().catch(() => ({}))) as { authenticated?: boolean; error?: string }
  if (!res.ok || !data.authenticated) {
    return { ok: false, error: data.error || '登录失败，请检查密码' }
  }
  return { ok: true }
}

export async function logoutSession(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  }).catch(() => undefined)
}

export async function fetchCloudTemplates(): Promise<CloudTemplatesPayload> {
  const res = await fetch('/api/templates', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })

  if (res.status === 401) {
    throw new AuthExpiredError()
  }

  const data = (await res.json().catch(() => ({}))) as Partial<CloudTemplatesPayload> & {
    error?: string
  }
  if (!res.ok) {
    throw new Error(data.error || '读取云端模板失败')
  }

  return {
    templates: Array.isArray(data.templates) ? data.templates : [],
    defaultTemplateId: typeof data.defaultTemplateId === 'string' ? data.defaultTemplateId : null,
    hiddenBuiltinIds: Array.isArray(data.hiddenBuiltinIds)
      ? data.hiddenBuiltinIds.filter((id): id is string => typeof id === 'string')
      : [],
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : null,
  }
}

export async function saveCloudTemplates(
  templates: LabelTemplate[],
  defaultTemplateId: string,
  hiddenBuiltinIds: string[],
): Promise<{ updatedAt: number }> {
  const res = await fetch('/api/templates', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ templates, defaultTemplateId, hiddenBuiltinIds }),
  })

  if (res.status === 401) {
    throw new AuthExpiredError()
  }

  const data = (await res.json().catch(() => ({}))) as { updatedAt?: number; error?: string }
  if (!res.ok) {
    throw new Error(data.error || '保存云端模板失败')
  }

  return { updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now() }
}
