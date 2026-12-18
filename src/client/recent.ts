import type {} from '@deepseek-ai/dsh-agent/types'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import { choiceKey, selection, type Preset } from './presets.js'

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
    if (!row || row.blank || row.origin === 'subagent' || row.origin === 'side') continue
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
