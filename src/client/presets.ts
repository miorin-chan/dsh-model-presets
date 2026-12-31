import type { ModelSelection } from '@deepseek-ai/dsh-api-remotes/client'
import type { ModelProviderGroup } from '@deepseek-ai/dsh-api-settings-controller/types'
import type { ModelDirectory } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { Translate } from './labels.js'
import { acpChoice, acpPreset, type AcpGroup, type AcpModelChoice } from './acp.js'

export const NS = 'dsh-model-presets'
export const PACKAGE_NAME = '@miorin/dsh-model-presets'
export type Groups = readonly (ModelProviderGroup | AcpGroup)[]
export type Preset = ModelSelection | { provider?: undefined; model: string; reasoningEffort?: string }
export interface PresetConfig {
  presets: readonly ModelSelection[]
  acpPresets?: Record<string, AcpModelChoice[]>
  usePresetSlider?: boolean
}

export function presetsFor(config: PresetConfig | undefined, profileId?: string): readonly Preset[] {
  if (profileId === undefined) return config?.presets ?? []
  const buckets = config?.acpPresets
  return buckets && Object.hasOwn(buckets, profileId) ? buckets[profileId].map(acpPreset) : []
}

export type PresetForm = ConfigForm<PresetConfig>
export type SaveResult = 'ok' | 'saveFailed' | 'conflict' | 'readOnly' | 'duplicate'

export function sameChoice(a: Preset, b: Preset): boolean {
  return a.provider === b.provider && a.model === b.model && a.reasoningEffort === b.reasoningEffort
}

export function choiceKey(p: Preset): string {
  return JSON.stringify([p.provider, p.model, p.reasoningEffort])
}

/** Never send a preset's display name or extra fields to a model selection endpoint. */
export function selection({ provider, model, reasoningEffort }: Preset) {
  if (provider === undefined) throw new TypeError('Expected a DSH preset')
  return { provider, model, ...reasoningEffort === undefined ? {} : { reasoningEffort } }
}

export function providerName(group: ModelProviderGroup, t: Translate): string {
  return group.id === 'deepseek-account' ? t('account') : group.name || group.id
}

/** Distinguish duplicate display names even when a narrow row truncates the suffix. */
export function optionLabel(id: string, name: string, repeated: boolean): string {
  return repeated && id !== name && name ? `${id} · ${name}` : name || id
}

function catalogLabel<T extends { id: string | undefined }>(items: readonly T[], selected: T, nameOf: (item: T) => string) {
  const name = nameOf(selected)
  return selected.id === undefined ? name : optionLabel(selected.id, name, items.some(item => item.id !== selected.id && nameOf(item) === name))
}

function lookup(groups: Groups, p: Preset) {
  const provider = groups.find(group => group.id === p.provider)
  const model = provider?.models.find(item => item.id === p.model)
  const reasoning = model?.reasoning
  // Match the native menu's omission of non-default 'off' on the two built-in routes.
  const hideOff = (p.provider === 'deepseek-account' || p.provider === 'deepseek-official')
    && reasoning?.defaultEffort !== 'off'
  const efforts = reasoning?.efforts ?? []
  return { provider, model, efforts: hideOff ? efforts.filter(level => level.id !== 'off') : efforts }
}

export function offeredEfforts(groups: Groups, p: Preset) {
  return lookup(groups, p).efforts
}

/** Prefer an unused default before trying explicit efforts. Keep manual editing available when all are saved. */
export function initialDraft(groups: Groups, presets: readonly Preset[]): Preset | undefined {
  const saved = new Set(presets.map(choiceKey))
  let first: Preset | undefined
  let alternate: Preset | undefined
  for (const group of groups) {
    for (const model of group.models) {
      const preset = { provider: group.id, model: model.id }
      first ??= preset
      if (!saved.has(choiceKey(preset))) return preset
      alternate ??= offeredEfforts(groups, preset).map(({ id }) => ({ ...preset, reasoningEffort: id }))
        .find(option => !saved.has(choiceKey(option)))
    }
  }
  return alternate ?? first
}

function resolve(groups: Groups, p: Preset) {
  const { provider, model, efforts } = lookup(groups, p)
  const effort = efforts.find(item => item.id === p.reasoningEffort)
  const unobserved = p.provider === undefined && model?.reasoning === undefined
  const reason = !provider ? 'missingProvider' : !model ? 'missingModel'
    : p.reasoningEffort !== undefined && !effort && !unobserved ? 'missingEffort' : undefined
  return { provider, model, effort, reason } as const
}

export function describe(groups: Groups, p: Preset, t: Translate) {
  const { provider, model, effort, reason } = resolve(groups, p)
  const modelName = provider && model ? catalogLabel(provider.models, model, m => m.name || m.id) : p.model
  const providerLabel = provider ? catalogLabel(groups, provider, g => g.id === undefined ? g.name : providerName(g, t)) : p.provider
  const level = p.reasoningEffort === undefined
    ? p.provider === undefined ? t('modelOnly') : model?.reasoning ? t('followDefault') : undefined
    : effort?.name || p.reasoningEffort || t('followDefault')
  return {
    title: modelName,
    detail: [level, providerLabel].filter(Boolean).join(' · '),
    unavailable: reason && t(reason),
  }
}

export function sliderAvailable(enabled: boolean, presets: readonly Preset[]) {
  return enabled && presets.length >= 2 && new Set(presets.map(choiceKey)).size === presets.length
}

export function compactCaption(groups: Groups, p: Preset, t: Translate) {
  const { model, effort } = resolve(groups, p)
  const reasoning = model?.reasoning
  if (p.provider === undefined) {
    const level = p.reasoningEffort === undefined ? t('modelOnly') : effort?.name || p.reasoningEffort || t('followDefault')
    return { model: model?.name || p.model, level }
  }
  const fallback = reasoning?.efforts.find(e => e.id === reasoning.defaultEffort)?.name ?? reasoning?.defaultEffort
  const level = effort?.name || p.reasoningEffort || (reasoning
    ? [fallback, t('followDefault')].filter(Boolean).join(' · ') : t('noEffort'))
  return { model: model?.name || p.model, level }
}

/** Never submit a stale snapshot or rewrite the other field alongside a change. */
async function saveField(form: PresetForm, field: keyof PresetConfig,
  value: boolean | ReturnType<typeof selection>[] | Record<string, AcpModelChoice[]>, revision: number): Promise<SaveResult> {
  const live = form.getSnapshot()
  if (!live.writable || live.status !== 'ready') return 'readOnly'
  if (live.revision !== revision) return 'conflict'
  try {
    const ok = await form.mutate([{ op: 'set', path: [field], value }], revision)
    if (ok) return 'ok'
    return form.getSnapshot().revision !== revision ? 'conflict' : 'saveFailed'
  } catch {
    return 'saveFailed'
  }
}

export async function savePresets(form: PresetForm, next: readonly Preset[], revision: number, profileId?: string): Promise<SaveResult> {
  // A legacy list may have several duplicate pairs. Allow a repair one row at a time.
  const keys = next.map(choiceKey)
  if (new Set(keys).size !== keys.length) {
    const before = presetsFor(form.getSnapshot().value, profileId).map(choiceKey)
    const duplicates = (items: string[]) => items.filter((key, i) => items.indexOf(key) !== i)
    const old = duplicates(before)
    const remaining = duplicates(keys)
    if (remaining.length >= old.length || remaining.some(key => {
      const at = old.indexOf(key)
      if (at < 0) return true
      old.splice(at, 1)
      return false
    })) return 'duplicate'
  }
  if (profileId !== undefined) {
    const buckets = { ...form.getSnapshot().value?.acpPresets, [profileId]: next.map(acpChoice) }
    if (!next.length) delete buckets[profileId]
    return saveField(form, 'acpPresets', buckets, revision)
  }
  return saveField(form, 'presets', next.map(selection), revision)
}

export function saveSlider(form: PresetForm, enabled: boolean, revision: number) {
  return saveField(form, 'usePresetSlider', enabled, revision)
}

/** Recheck live state in the click handler. Directory.select sets pending synchronously. */
export async function choosePreset(directory: ModelDirectory, p: Preset, controls: {
  locked: boolean
  dismiss: () => void
  reportFailure: (message: string) => void
}, t: Translate): Promise<void> {
  const state = directory.store.getSnapshot()
  if (controls.locked || state.pending || state.routable === null || resolve(state.groups, p).reason) return
  controls.dismiss()
  if (state.current && sameChoice(state.current, p)) return
  try {
    const result = await directory.select(selection(p))
    if (!result.ok) controls.reportFailure(t('switchFailed', { message: result.error.message }))
  } catch (error) {
    controls.reportFailure(t('switchFailed', { message: error instanceof Error ? error.message : String(error) }))
  }
}
