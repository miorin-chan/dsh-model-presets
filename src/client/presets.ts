import type { ModelSelection } from '@deepseek-ai/dsh-api-remotes/client'
import type { ModelProviderGroup } from '@deepseek-ai/dsh-api-settings-controller/types'
import type { ModelDirectory } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { Translate } from './labels.js'

export const NS = 'dsh-model-presets'
export const PACKAGE_NAME = '@miorin/dsh-model-presets'
export type Groups = readonly ModelProviderGroup[]
export type Preset = ModelSelection & { readonly name?: string }
export type PresetForm = ConfigForm<{ presets: readonly Preset[] }>
export type SaveResult = 'ok' | 'saveFailed' | 'conflict' | 'readOnly' | 'duplicate'

export function sameChoice(a: Preset, b: Preset): boolean {
  return a.provider === b.provider && a.model === b.model && a.reasoningEffort === b.reasoningEffort
}

export function choiceKey(p: Preset): string {
  return JSON.stringify([p.provider, p.model, p.reasoningEffort])
}

/** Never send a preset's display name or extra fields to a model selection endpoint. */
export function selection({ provider, model, reasoningEffort }: Preset) {
  return { provider, model, ...reasoningEffort === undefined ? {} : { reasoningEffort } }
}

export function providerName(group: Groups[number], t: Translate): string {
  return group.id === 'deepseek-account' ? t('account') : group.name || group.id
}

/** Distinguish duplicate display names even when a narrow row truncates the suffix. */
export function optionLabel(id: string, name: string, repeated: boolean): string {
  return repeated && id !== name && name ? `${id} · ${name}` : name || id
}

function catalogLabel<T extends { id: string }>(items: readonly T[], selected: T, nameOf: (item: T) => string) {
  const name = nameOf(selected)
  return optionLabel(selected.id, name, items.some(item => item.id !== selected.id && nameOf(item) === name))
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

function resolve(groups: Groups, p: Preset) {
  const { provider, model, efforts } = lookup(groups, p)
  const effort = efforts.find(item => item.id === p.reasoningEffort)
  const reason = !provider ? 'missingProvider' : !model ? 'missingModel'
    : p.reasoningEffort !== undefined && !effort ? 'missingEffort' : undefined
  return { provider, model, effort, reason } as const
}

export function describe(groups: Groups, p: Preset, t: Translate) {
  const { provider, model, effort, reason } = resolve(groups, p)
  const modelName = provider && model ? catalogLabel(provider.models, model, m => m.name || m.id) : p.model
  const providerLabel = provider ? catalogLabel(groups, provider, g => providerName(g, t)) : p.provider
  const level = p.reasoningEffort === undefined
    ? model?.reasoning ? t('followDefault') : undefined
    : effort?.name || p.reasoningEffort
  const name = p.name?.trim()
  return {
    title: name || modelName,
    detail: [level, providerLabel, name ? modelName : undefined].filter(Boolean).join(' · '),
    unavailable: reason && t(reason),
  }
}

/** Do not overwrite a newly accepted list using a stale editor's copy. */
export async function savePresets(form: PresetForm, next: readonly Preset[], revision: number): Promise<SaveResult> {
  const live = form.getSnapshot()
  if (!live.writable || live.status !== 'ready') return 'readOnly'
  if (live.revision !== revision) return 'conflict'
  if (new Set(next.map(choiceKey)).size !== next.length) return 'duplicate'
  const value = next.map(p => ({ ...selection(p), ...p.name?.trim() ? { name: p.name.trim() } : {} }))
  try {
    const ok = await form.mutate([{ op: 'set', path: ['presets'], value }], revision)
    if (ok) return 'ok'
    return form.getSnapshot().revision !== revision ? 'conflict' : 'saveFailed'
  } catch {
    return 'saveFailed'
  }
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
