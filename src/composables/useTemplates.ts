import { computed, nextTick, ref, watch } from 'vue'
import { BUILTIN_TEMPLATES, createBaseConfig } from '@/data/presets'
import { AuthExpiredError, fetchCloudTemplates, saveCloudTemplates } from '@/core/cloudApi'
import type { LabelStyleConfig, LabelTemplate, TemplateExportPayload } from '@/types/template'

const STORAGE_KEY_TEMPLATES = 'liteqr.customTemplates.v1'
const STORAGE_KEY_DEFAULT_ID = 'liteqr.defaultTemplateId.v1'
const STORAGE_KEY_HIDDEN_BUILTINS = 'liteqr.hiddenBuiltins.v1'
const STORAGE_KEY_EDITOR_DRAFT = 'liteqr.editorDraft.v1'
export const MAX_CUSTOM_TEMPLATES = 200

interface EditorDraft {
  activeTemplateId: string
  config: LabelStyleConfig
}

function loadEditorDraft(): EditorDraft | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EDITOR_DRAFT)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<EditorDraft>
    if (!parsed || typeof parsed.activeTemplateId !== 'string' || !parsed.config) return null
    return {
      activeTemplateId: parsed.activeTemplateId,
      config: createBaseConfig(parsed.config),
    }
  } catch {
    return null
  }
}

function saveEditorDraft(activeTemplateId: string, config: LabelStyleConfig): void {
  try {
    localStorage.setItem(
      STORAGE_KEY_EDITOR_DRAFT,
      JSON.stringify({ activeTemplateId, config }),
    )
  } catch {
    // Ignore storage quota errors
  }
}

export type SyncStatus = 'idle' | 'loading' | 'syncing' | 'synced' | 'error'

function deepCloneConfig(config: LabelStyleConfig): LabelStyleConfig {
  return JSON.parse(JSON.stringify(config)) as LabelStyleConfig
}

function normalizeCustomTemplates(rawList: unknown): LabelTemplate[] {
  if (!Array.isArray(rawList)) return []
  return rawList
    .filter(
      (t): t is LabelTemplate =>
        Boolean(t) && typeof t.id === 'string' && typeof t.name === 'string' && Boolean(t.config),
    )
    .map((t) => ({
      ...t,
      schemaVersion: 1 as const,
      builtin: false,
      sampleCode: typeof t.sampleCode === 'string' && t.sampleCode ? t.sampleCode : 'A-01-05',
      config: createBaseConfig(t.config),
    }))
}

function loadLocalCustomTemplates(): LabelTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TEMPLATES)
    if (!raw) return []
    return normalizeCustomTemplates(JSON.parse(raw))
  } catch {
    return []
  }
}

function loadLocalDefaultTemplateId(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_DEFAULT_ID) || BUILTIN_TEMPLATES[0].id
  } catch {
    return BUILTIN_TEMPLATES[0].id
  }
}

function loadLocalHiddenBuiltinIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HIDDEN_BUILTINS)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function useTemplates(options: { onAuthExpired?: () => void } = {}) {
  const customTemplates = ref<LabelTemplate[]>(loadLocalCustomTemplates())
  const defaultTemplateId = ref<string>(loadLocalDefaultTemplateId())
  const hiddenBuiltinIds = ref<string[]>(loadLocalHiddenBuiltinIds())

  // Cloud sync state
  const cloudSyncEnabled = ref(false)
  const syncStatus = ref<SyncStatus>('idle')
  const syncError = ref<string | null>(null)
  const lastSyncedAt = ref<number | null>(null)

  let suppressNextCloudPush = false
  let cloudPushTimer: ReturnType<typeof setTimeout> | null = null

  const visibleBuiltinTemplates = computed<LabelTemplate[]>(() =>
    BUILTIN_TEMPLATES.filter((t) => !hiddenBuiltinIds.value.includes(t.id)),
  )

  const hiddenBuiltinCount = computed<number>(
    () => BUILTIN_TEMPLATES.length - visibleBuiltinTemplates.value.length,
  )

  const allTemplates = computed<LabelTemplate[]>(() => [
    ...visibleBuiltinTemplates.value,
    ...customTemplates.value,
  ])

  const resolvedDefaultTemplate = computed<LabelTemplate>(() => {
    return (
      allTemplates.value.find((t) => t.id === defaultTemplateId.value) ||
      allTemplates.value[0] ||
      BUILTIN_TEMPLATES[0]
    )
  })

  const initialDraft = loadEditorDraft()
  const hasRestoredDraft = Boolean(initialDraft)

  const activeTemplateId = ref<string>(
    initialDraft && allTemplates.value.some((t) => t.id === initialDraft.activeTemplateId)
      ? initialDraft.activeTemplateId
      : initialDraft
        ? initialDraft.activeTemplateId
        : resolvedDefaultTemplate.value.id,
  )
  const currentConfig = ref<LabelStyleConfig>(
    initialDraft
      ? deepCloneConfig(initialDraft.config)
      : deepCloneConfig(resolvedDefaultTemplate.value.config),
  )

  const activeTemplate = computed<LabelTemplate | undefined>(() =>
    allTemplates.value.find((t) => t.id === activeTemplateId.value),
  )

  const hasUnsavedChanges = computed<boolean>(() => {
    const tpl = activeTemplate.value
    if (!tpl) return true
    return JSON.stringify(tpl.config) !== JSON.stringify(currentConfig.value)
  })

  async function pushTemplatesToCloud(): Promise<boolean> {
    if (!cloudSyncEnabled.value) return false
    syncStatus.value = 'syncing'
    syncError.value = null
    try {
      const res = await saveCloudTemplates(
        customTemplates.value,
        defaultTemplateId.value,
        hiddenBuiltinIds.value,
      )
      lastSyncedAt.value = res.updatedAt
      syncStatus.value = 'synced'
      return true
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        cloudSyncEnabled.value = false
        syncStatus.value = 'idle'
        options.onAuthExpired?.()
        return false
      }
      syncStatus.value = 'error'
      syncError.value = err instanceof Error ? err.message : '云端同步失败'
      return false
    }
  }

  function scheduleCloudPush() {
    if (!cloudSyncEnabled.value || suppressNextCloudPush) return
    if (cloudPushTimer) clearTimeout(cloudPushTimer)
    syncStatus.value = 'syncing'
    cloudPushTimer = setTimeout(() => {
      void pushTemplatesToCloud()
    }, 350)
  }

  watch(
    customTemplates,
    (list) => {
      try {
        localStorage.setItem(STORAGE_KEY_TEMPLATES, JSON.stringify(list))
      } catch {
        // Ignore storage quota errors
      }
      scheduleCloudPush()
    },
    { deep: true },
  )

  watch(defaultTemplateId, (id) => {
    try {
      localStorage.setItem(STORAGE_KEY_DEFAULT_ID, id)
    } catch {
      // Ignore storage errors
    }
    scheduleCloudPush()
  })

  watch(
    hiddenBuiltinIds,
    (ids) => {
      try {
        localStorage.setItem(STORAGE_KEY_HIDDEN_BUILTINS, JSON.stringify(ids))
      } catch {
        // Ignore storage errors
      }
      scheduleCloudPush()
    },
    { deep: true },
  )

  watch(
    [activeTemplateId, currentConfig],
    ([id, cfg]) => {
      saveEditorDraft(id, cfg)
    },
    { deep: true },
  )

  async function enableCloudSync(): Promise<{ migratedLocal: number }> {
    cloudSyncEnabled.value = true
    syncStatus.value = 'loading'
    syncError.value = null

    try {
      const cloud = await fetchCloudTemplates()
      const cloudList = normalizeCustomTemplates(cloud.templates)

      // If cloud is brand new (empty) while this browser already has local custom templates,
      // push local templates up to cloud so the user never loses existing work.
      if (cloudList.length === 0 && cloud.updatedAt === null && customTemplates.value.length > 0) {
        const migratedLocal = customTemplates.value.length
        await pushTemplatesToCloud()
        return { migratedLocal }
      }

      suppressNextCloudPush = true
      customTemplates.value = cloudList
      hiddenBuiltinIds.value = cloud.hiddenBuiltinIds
      if (cloud.defaultTemplateId) {
        defaultTemplateId.value = cloud.defaultTemplateId
      }
      const available = [
        ...BUILTIN_TEMPLATES.filter((t) => !hiddenBuiltinIds.value.includes(t.id)),
        ...cloudList,
      ]

      // If this browser already restored an editor session from before refresh, keep the user's
      // current template & tweaked config; only switch to cloud default on a fresh browser/device
      // or if the previously active template no longer exists.
      const draftStillMatchesTemplate = available.some((t) => t.id === activeTemplateId.value)
      if (!hasRestoredDraft || (!draftStillMatchesTemplate && activeTemplateId.value !== '')) {
        const nextDefault =
          available.find((t) => t.id === defaultTemplateId.value) ||
          available[0] ||
          BUILTIN_TEMPLATES[0]
        activeTemplateId.value = nextDefault.id
        currentConfig.value = deepCloneConfig(nextDefault.config)
      }
      await nextTick()
      suppressNextCloudPush = false

      lastSyncedAt.value = cloud.updatedAt
      syncStatus.value = 'synced'
      return { migratedLocal: 0 }
    } catch (err) {
      suppressNextCloudPush = false
      if (err instanceof AuthExpiredError) {
        cloudSyncEnabled.value = false
        syncStatus.value = 'idle'
        options.onAuthExpired?.()
        return { migratedLocal: 0 }
      }
      syncStatus.value = 'error'
      syncError.value = err instanceof Error ? err.message : '拉取云端模板失败'
      return { migratedLocal: 0 }
    }
  }

  function disableCloudSync(): void {
    if (cloudPushTimer) {
      clearTimeout(cloudPushTimer)
      cloudPushTimer = null
    }
    cloudSyncEnabled.value = false
    syncStatus.value = 'idle'
    syncError.value = null
  }

  function selectTemplate(templateId: string): LabelTemplate | null {
    const found = allTemplates.value.find((t) => t.id === templateId)
    if (!found) return null
    activeTemplateId.value = found.id
    currentConfig.value = deepCloneConfig(found.config)
    return found
  }

  function resetToActiveTemplate(): void {
    const tpl = activeTemplate.value
    if (tpl) {
      currentConfig.value = deepCloneConfig(tpl.config)
    }
  }

  function saveAsNewTemplate(name: string, sampleCode: string, description = ''): LabelTemplate | null {
    if (customTemplates.value.length >= MAX_CUSTOM_TEMPLATES) return null
    const now = Date.now()
    const newTemplate: LabelTemplate = {
      schemaVersion: 1,
      id: `custom-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim() || `自定义模板 ${customTemplates.value.length + 1}`,
      description: description.trim() || undefined,
      builtin: false,
      sampleCode: sampleCode.trim() || 'A-01-05',
      createdAt: now,
      updatedAt: now,
      config: deepCloneConfig(currentConfig.value),
    }
    customTemplates.value = [newTemplate, ...customTemplates.value]
    activeTemplateId.value = newTemplate.id
    return newTemplate
  }

  function updateActiveCustomTemplate(sampleCode?: string): boolean {
    const idx = customTemplates.value.findIndex((t) => t.id === activeTemplateId.value)
    if (idx === -1) return false
    const existing = customTemplates.value[idx]
    customTemplates.value[idx] = {
      ...existing,
      sampleCode: sampleCode?.trim() || existing.sampleCode,
      updatedAt: Date.now(),
      config: deepCloneConfig(currentConfig.value),
    }
    return true
  }

  function renameTemplate(templateId: string, newName: string): boolean {
    const trimmed = newName.trim()
    if (!trimmed) return false
    const idx = customTemplates.value.findIndex((t) => t.id === templateId)
    if (idx === -1) return false
    customTemplates.value[idx] = {
      ...customTemplates.value[idx],
      name: trimmed,
      updatedAt: Date.now(),
    }
    return true
  }

  function duplicateTemplate(templateId: string): LabelTemplate | null {
    if (customTemplates.value.length >= MAX_CUSTOM_TEMPLATES) return null
    const source = allTemplates.value.find((t) => t.id === templateId)
    if (!source) return null
    const now = Date.now()
    const copy: LabelTemplate = {
      schemaVersion: 1,
      id: `custom-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: `${source.name} (副本)`,
      description: source.description,
      builtin: false,
      sampleCode: source.sampleCode,
      createdAt: now,
      updatedAt: now,
      config: deepCloneConfig(source.config),
    }
    customTemplates.value = [copy, ...customTemplates.value]
    activeTemplateId.value = copy.id
    currentConfig.value = deepCloneConfig(copy.config)
    return copy
  }

  function deleteTemplate(templateId: string): boolean {
    // Check custom templates first
    const customIdx = customTemplates.value.findIndex((t) => t.id === templateId)
    if (customIdx !== -1) {
      customTemplates.value.splice(customIdx, 1)
    } else if (
      BUILTIN_TEMPLATES.some((t) => t.id === templateId) &&
      !hiddenBuiltinIds.value.includes(templateId)
    ) {
      hiddenBuiltinIds.value = [...hiddenBuiltinIds.value, templateId]
    } else {
      return false
    }

    const remaining = allTemplates.value
    if (defaultTemplateId.value === templateId) {
      defaultTemplateId.value = remaining[0]?.id || BUILTIN_TEMPLATES[0].id
    }
    if (activeTemplateId.value === templateId) {
      if (remaining[0]) {
        selectTemplate(remaining[0].id)
      } else {
        activeTemplateId.value = ''
      }
    }
    return true
  }

  function restoreBuiltinTemplates(): void {
    hiddenBuiltinIds.value = []
    if (!activeTemplate.value && BUILTIN_TEMPLATES[0]) {
      selectTemplate(BUILTIN_TEMPLATES[0].id)
    }
  }

  function setAsDefaultTemplate(templateId: string): void {
    if (allTemplates.value.some((t) => t.id === templateId)) {
      defaultTemplateId.value = templateId
    }
  }

  function exportTemplatesJson(onlyCustom = true): string {
    const list = onlyCustom ? customTemplates.value : allTemplates.value
    const payload: TemplateExportPayload = {
      app: 'LiteQR',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      templates: list,
    }
    return JSON.stringify(payload, null, 2)
  }

  function importTemplatesJson(jsonText: string): {
    importedCount: number
    truncatedCount?: number
    error?: string
  } {
    try {
      const remainingSlots = MAX_CUSTOM_TEMPLATES - customTemplates.value.length
      if (remainingSlots <= 0) {
        return {
          importedCount: 0,
          error: `自定义模板已达上限（最多 ${MAX_CUSTOM_TEMPLATES} 个），请先删除部分旧模板`,
        }
      }

      const parsed = JSON.parse(jsonText) as Partial<TemplateExportPayload> | LabelTemplate[]
      const rawList = Array.isArray(parsed) ? parsed : parsed?.templates
      if (!Array.isArray(rawList) || rawList.length === 0) {
        return { importedCount: 0, error: '未在文件中找到有效的模板列表' }
      }

      const now = Date.now()
      const validIncoming: LabelTemplate[] = []
      rawList.forEach((item, index) => {
        if (!item || typeof item.name !== 'string' || !item.config) return
        validIncoming.push({
          schemaVersion: 1,
          id: `custom-imp-${now}-${index}-${Math.random().toString(36).slice(2, 6)}`,
          name: item.name.trim().slice(0, 60) || `导入模板 ${index + 1}`,
          description: typeof item.description === 'string' ? item.description.trim().slice(0, 120) : undefined,
          builtin: false,
          sampleCode:
            typeof item.sampleCode === 'string' && item.sampleCode.trim()
              ? item.sampleCode.trim().slice(0, 200)
              : 'A-01-05',
          createdAt: now,
          updatedAt: now,
          config: createBaseConfig(item.config),
        })
      })

      if (validIncoming.length === 0) {
        return { importedCount: 0, error: '模板格式无效，未能导入任何模板' }
      }

      const accepted = validIncoming.slice(0, remainingSlots)
      const truncatedCount = validIncoming.length - accepted.length

      customTemplates.value = [...accepted, ...customTemplates.value]
      selectTemplate(accepted[0].id)
      return { importedCount: accepted.length, truncatedCount }
    } catch {
      return { importedCount: 0, error: 'JSON 解析失败，请确认导入的是 LiteQR 模板文件' }
    }
  }

  return {
    allTemplates,
    builtinTemplates: visibleBuiltinTemplates,
    hiddenBuiltinCount,
    customTemplates,
    activeTemplateId,
    activeTemplate,
    defaultTemplateId,
    currentConfig,
    hasUnsavedChanges,
    cloudSyncEnabled,
    syncStatus,
    syncError,
    lastSyncedAt,
    enableCloudSync,
    disableCloudSync,
    retryCloudSync: pushTemplatesToCloud,
    selectTemplate,
    resetToActiveTemplate,
    saveAsNewTemplate,
    updateActiveCustomTemplate,
    renameTemplate,
    duplicateTemplate,
    deleteTemplate,
    restoreBuiltinTemplates,
    setAsDefaultTemplate,
    exportTemplatesJson,
    importTemplatesJson,
  }
}
