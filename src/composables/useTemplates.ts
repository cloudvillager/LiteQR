import { computed, ref, watch } from 'vue'
import { BUILTIN_TEMPLATES, createBaseConfig } from '@/data/presets'
import type { LabelStyleConfig, LabelTemplate, TemplateExportPayload } from '@/types/template'

const STORAGE_KEY_TEMPLATES = 'liteqr.customTemplates.v1'
const STORAGE_KEY_DEFAULT_ID = 'liteqr.defaultTemplateId.v1'

function deepCloneConfig(config: LabelStyleConfig): LabelStyleConfig {
  return JSON.parse(JSON.stringify(config)) as LabelStyleConfig
}

function loadCustomTemplates(): LabelTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TEMPLATES)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((t): t is LabelTemplate => t && typeof t.id === 'string' && typeof t.name === 'string' && t.config)
      .map((t) => ({
        ...t,
        schemaVersion: 1 as const,
        builtin: false,
        sampleCode: typeof t.sampleCode === 'string' && t.sampleCode ? t.sampleCode : 'A-01-05',
        config: createBaseConfig(t.config),
      }))
  } catch {
    return []
  }
}

function loadDefaultTemplateId(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_DEFAULT_ID) || BUILTIN_TEMPLATES[0].id
  } catch {
    return BUILTIN_TEMPLATES[0].id
  }
}

export function useTemplates() {
  const customTemplates = ref<LabelTemplate[]>(loadCustomTemplates())
  const defaultTemplateId = ref<string>(loadDefaultTemplateId())

  const allTemplates = computed<LabelTemplate[]>(() => [
    ...BUILTIN_TEMPLATES,
    ...customTemplates.value,
  ])

  // Ensure defaultTemplateId points to an existing template
  const resolvedDefaultTemplate = computed<LabelTemplate>(() => {
    return (
      allTemplates.value.find((t) => t.id === defaultTemplateId.value) ||
      BUILTIN_TEMPLATES[0]
    )
  })

  const activeTemplateId = ref<string>(resolvedDefaultTemplate.value.id)
  const currentConfig = ref<LabelStyleConfig>(deepCloneConfig(resolvedDefaultTemplate.value.config))

  const activeTemplate = computed<LabelTemplate | undefined>(() =>
    allTemplates.value.find((t) => t.id === activeTemplateId.value),
  )

  const hasUnsavedChanges = computed<boolean>(() => {
    const tpl = activeTemplate.value
    if (!tpl) return true
    return JSON.stringify(tpl.config) !== JSON.stringify(currentConfig.value)
  })

  watch(
    customTemplates,
    (list) => {
      try {
        localStorage.setItem(STORAGE_KEY_TEMPLATES, JSON.stringify(list))
      } catch {
        // Ignore storage quota errors
      }
    },
    { deep: true },
  )

  watch(defaultTemplateId, (id) => {
    try {
      localStorage.setItem(STORAGE_KEY_DEFAULT_ID, id)
    } catch {
      // Ignore storage errors
    }
  })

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

  function saveAsNewTemplate(name: string, sampleCode: string, description = ''): LabelTemplate {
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
    const idx = customTemplates.value.findIndex((t) => t.id === templateId)
    if (idx === -1) return false
    customTemplates.value.splice(idx, 1)
    if (defaultTemplateId.value === templateId) {
      defaultTemplateId.value = BUILTIN_TEMPLATES[0].id
    }
    if (activeTemplateId.value === templateId) {
      selectTemplate(defaultTemplateId.value)
    }
    return true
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

  function importTemplatesJson(jsonText: string): { importedCount: number; error?: string } {
    try {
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
          name: item.name.trim() || `导入模板 ${index + 1}`,
          description: item.description,
          builtin: false,
          sampleCode: typeof item.sampleCode === 'string' && item.sampleCode ? item.sampleCode : 'A-01-05',
          createdAt: now,
          updatedAt: now,
          config: createBaseConfig(item.config),
        })
      })

      if (validIncoming.length === 0) {
        return { importedCount: 0, error: '模板格式无效，未能导入任何模板' }
      }

      customTemplates.value = [...validIncoming, ...customTemplates.value]
      selectTemplate(validIncoming[0].id)
      return { importedCount: validIncoming.length }
    } catch {
      return { importedCount: 0, error: 'JSON 解析失败，请确认导入的是 LiteQR 模板文件' }
    }
  }

  return {
    allTemplates,
    builtinTemplates: BUILTIN_TEMPLATES,
    customTemplates,
    activeTemplateId,
    activeTemplate,
    defaultTemplateId,
    currentConfig,
    hasUnsavedChanges,
    selectTemplate,
    resetToActiveTemplate,
    saveAsNewTemplate,
    updateActiveCustomTemplate,
    renameTemplate,
    duplicateTemplate,
    deleteTemplate,
    setAsDefaultTemplate,
    exportTemplatesJson,
    importTemplatesJson,
  }
}
