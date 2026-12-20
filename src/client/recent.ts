import type {} from '@deepseek-ai/dsh-agent/types'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import { isListedSession } from '@miorin/dsh-session-list/catalog'
import type { Translate } from './labels.js'
import { choiceKey, describe, sameChoice, selection, type Groups, type Preset } from './presets.js'

export const RECENT_LIMIT = 50
export interface Suggestion {
  readonly preset: Preset
  count: number
}

/**
 * The session list already carries a summary projection. Never retain a session,
 * refresh a cold projection, or turn an unsent `next` choice into a history hit.
 */
export function recentChoices(list: SessionListState): Suggestion[] {
  const counts = new Map<string, Suggestion>()
  let seen = 0
  for (const id of list.ids) {
    const row = list.byId[id]
    if (!isListedSession(row)) continue
    if (seen++ >= RECENT_LIMIT) break
    const last = row.projectionValues?.modelSelection?.lastUsed
    if (!last?.provider || !last.model) continue
    const key = choiceKey(last)
    const hit = counts.get(key)
    if (hit) hit.count++
    else counts.set(key, { preset: selection(last), count: 1 })
  }
  // Stable sort keeps the most recently seen choice first for equal counts.
  return Array.from(counts.values()).sort((a, b) => b.count - a.count)
}

export function sameSuggestions(a: readonly Suggestion[], b: readonly Suggestion[]) {
  return a.length === b.length && a.every(({ count, preset }, i) => count === b[i].count && sameChoice(preset, b[i].preset))
}

/** Filter before limiting the visible rows, so saved favorites never crowd out other choices. */
export function availableSuggestions(recent: readonly Suggestion[], presets: readonly Preset[], groups: Groups, t: Translate) {
  const saved = new Set(presets.map(choiceKey))
  return recent.flatMap(({ preset, count }) => {
    const key = choiceKey(preset)
    if (saved.has(key)) return []
    const { title, detail, unavailable } = describe(groups, preset, t)
    return unavailable ? [] : [{ key, preset, title, detail, count }]
  })
}

export const PREVIEW_LIMIT = 3

/** Keep a choice made in the full list visible after collapsing it. */
export function previewSuggestions(rows: ReturnType<typeof availableSuggestions>, selected: Preset) {
  const index = rows.findIndex(row => sameChoice(row.preset, selected))
  if (index < PREVIEW_LIMIT) return rows.slice(0, PREVIEW_LIMIT)
  return [...rows.slice(0, PREVIEW_LIMIT - 1), rows[index]]
}
