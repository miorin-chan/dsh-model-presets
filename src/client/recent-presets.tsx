import { useMemo, useState } from 'react'
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import { Button, IconCheckOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Translate } from './labels.js'
import { sameChoice, type Groups, type Preset } from './presets.js'
import { availableSuggestions, recentChoices, RECENT_LIMIT, sameSuggestions } from './recent.js'

interface Props {
  mode: 'draft'
  t: Translate
  useSessions: UseSessions
  groups: Groups
  presets: readonly Preset[]
  disabled: boolean
  selected: Preset
  choose: (preset: Preset) => void
}

const VISIBLE = 3

export function RecentPresets({ t, useSessions, groups, presets, disabled, selected, choose }: Props) {
  const recent = useSessions(recentChoices, sameSuggestions)
  const rows = useMemo(() => availableSuggestions(recent, presets, groups, t), [recent, presets, groups, t])
  const [expanded, setExpanded] = useState(false)
  if (!rows.length) return null

  return <div className="dsmp-recent" role="group" aria-label={t('recent')}>
    <style>{STYLE}</style>
    <div className="dsmp-recent-head">
      <span title={t('recentHint', { limit: RECENT_LIMIT })}>{t('recent')}</span>
      {rows.length > VISIBLE && <Button type="button" size="sm" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{t(expanded ? 'less' : 'more')}</Button>}
    </div>
    <div className="dsmp-recent-list scrollable">
      {(expanded ? rows : rows.slice(0, VISIBLE)).map(({ key, preset, title, detail, count }) => {
        const checked = sameChoice(selected, preset)
        const label = [title, detail, t('recentCount', { count })].join(' · ')
        return <button key={key} type="button" className="dsmp-recent-choice" disabled={disabled}
          aria-pressed={checked} aria-label={label} title={label} onClick={() => choose(preset)}>
          <span className="dsmp-recent-copy"><bdi>{title}</bdi><small>{detail}</small></span>
          {checked && <IconCheckOutlineRegular size={16} aria-hidden="true" />}
        </button>
      })}
    </div>
  </div>
}

const STYLE = `
.dsmp-recent { min-width: 0; container-type: inline-size; }
.dsmp-recent-head { display: flex; align-items: center; justify-content: space-between; min-height: 24px;
  font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-primary); }
.dsmp-recent-head button { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsmp-recent-list { max-height: min(32dvh, 248px); overflow-y: auto; overscroll-behavior: contain; }
.dsmp-recent-choice { display: flex; width: 100%; box-sizing: border-box; align-items: center; gap: 8px;
  min-height: 34px; padding: 6px 8px; border: 0; border-radius: var(--dsw-radius-sm); cursor: pointer;
  font: inherit; font-size: 13px; line-height: 20px; text-align: start; background: transparent; color: var(--dsw-alias-label-primary); }
.dsmp-recent-copy { display: flex; align-items: baseline; gap: 0 8px; min-width: 0; flex: 1; }
.dsmp-recent-copy > * { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsmp-recent-copy small { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsmp-recent-choice svg { flex: none; color: var(--dsw-alias-label-secondary); }
.dsmp-recent-choice[aria-pressed=true] { background: var(--dsw-alias-interactive-bg-hover); }
.dsmp-recent-choice[aria-pressed=true] svg { color: var(--dsw-alias-state-business-primary); }
.dsmp-recent-choice:disabled { cursor: default; opacity: .6; }
@media (hover: hover) { .dsmp-recent-choice:enabled:hover { background: var(--dsw-alias-interactive-bg-hover); } }
.dsmp-recent-choice:enabled:active { background: var(--dsw-alias-interactive-bg-active); }
.dsmp-recent-choice:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid
  var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }
@container (max-width: 330px) { .dsmp-recent-copy { display: grid; grid-template-columns: minmax(0, 1fr); } }
@media (pointer: coarse) { .dsmp-recent-choice { min-height: 40px; } }
`
