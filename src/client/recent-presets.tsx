import { useMemo, useState, useSyncExternalStore } from 'react'
import type { AcpSource } from './acp.js'
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import {
  Button, DisclosureRow, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconPlusOutlineRegular, StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { KnobItem } from '@miorin/dsh-plugin-knobs-ui'
import type { Translate } from './labels.js'
import { sameChoice, type Groups, type Preset } from './presets.js'
import { availableSuggestions, previewSuggestions, PREVIEW_LIMIT, recentChoices, RECENT_LIMIT, sameSuggestions } from './recent.js'

type Props = {
  acp: AcpSource
  t: Translate
  useSessions: UseSessions
  groups: Groups
  presets: readonly Preset[]
  disabled: boolean
  choose: (preset: Preset) => void
} & ({ mode: 'draft'; selected: Preset } | { mode: 'settings'; saving?: Preset; focusPresets: () => void })

const noSource = { subscribe: () => () => {}, getSnapshot: () => undefined }

export function RecentPresets(props: Props) {
  const { t, useSessions, groups, presets, disabled, choose } = props
  const group = groups[0]
  const profileId = group?.id === undefined ? group?.profileId : undefined
  const source = profileId === undefined ? noSource : props.acp
  const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot)
  const recent = useSessions(list => recentChoices(list, profileId !== undefined && snapshot ? { profileId, snapshot } : undefined), sameSuggestions)
  const rows = useMemo(() => availableSuggestions(recent, presets, groups, t), [recent, presets, groups, t])
  const [expanded, setExpanded] = useState(false)
  if (!rows.length) return null

  const draft = props.mode === 'draft'
  const visible = draft && !expanded ? previewSuggestions(rows, props.selected) : rows
  const list = <div className="dsmp-recent-list scrollable">
    {visible.map(({ key, preset, title, detail, count }) => {
      const checked = draft ? sameChoice(props.selected, preset) : undefined
      const saving = !draft && props.saving && sameChoice(props.saving, preset)
      const name = [title, detail, t('recentCount', { count })].join(' · ')
      const label = draft ? name : `${t('add')} · ${name}`
      return <button key={key} type="button" className="dsmp-recent-choice" disabled={disabled}
        aria-pressed={checked} aria-label={label} title={label} onClick={event => {
          // After saving, this row disappears. Give the modal a stable return target.
          const button = event.currentTarget
          if (!draft && button === button.ownerDocument.activeElement) {
            const header = button.closest('.dsmp-recent')?.querySelector<HTMLElement>('[data-disclosure-row]')
            if (rows.length > 1 && header) header.focus({ preventScroll: true })
            else props.focusPresets()
          }
          choose(preset)
        }}>
        <span className="dsmp-recent-copy"><bdi>{title}</bdi><small>{detail}</small></span>
        {checked && <IconCheckOutlineRegular size={16} aria-hidden="true" />}
        {!draft && (saving ? <StateDot state="ongoing" /> : <IconPlusOutlineRegular size={16} aria-hidden="true" />)}
      </button>
    })}
  </div>
  if (!draft) return <KnobItem className="dsmp-recent">
    <style>{STYLE}</style>
    <DisclosureRow icon={<IconChevronDownOutlineRegular />} title={`${t('recent')} (${rows.length})`}
      open={expanded} expandable expandOnRowClick previewChevron={false} onToggle={() => setExpanded(!expanded)}>
      {list}
    </DisclosureRow>
  </KnobItem>

  return <div className="dsmp-recent" role="group" aria-label={t('recent')}>
    <style>{STYLE}</style>
    <div className="dsmp-recent-head">
      <span title={t('recentHint', { limit: RECENT_LIMIT })}>{t('recent')}</span>
      {rows.length > PREVIEW_LIMIT && <Button type="button" size="sm" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{t(expanded ? 'less' : 'more')}</Button>}
    </div>
    {list}
  </div>
}

const STYLE = `
.dsmp-recent { min-width: 0; container-type: inline-size; }
.dsmp-recent [data-disclosure-row] { color: var(--dsw-alias-label-secondary); border-radius: var(--dsw-radius-sm); }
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
.dsmp-recent-choice:focus-visible, .dsmp-recent [data-disclosure-row]:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid
  var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }
@container (max-width: 330px) { .dsmp-recent-copy { display: grid; grid-template-columns: minmax(0, 1fr); } }
@media (pointer: coarse) { .dsmp-recent-choice { min-height: 40px; } }
`
