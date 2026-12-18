import type { ModelDirectory, ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { IconCheckOutlineRegular, IconPlusOutlineRegular, IconSettingsOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useSyncExternalStore } from 'react'
import { NS, choiceKey, choosePreset, describe, sameChoice } from './presets.js'
import { usePresets, type PresetActions } from './overlay.js'
import { PresetTitle, TITLE_STYLE } from './title.js'

type Props = PropsRuntime<'conversation.input.model.options'> & PropsLocale<typeof NS> & PresetActions
  & { directory: ModelDirectory }

export function PresetMenu(props: Props) {
  const { directory, t, presetForm, open } = props
  const { ready, writable, presets } = usePresets(presetForm)
  const { groups, current, pending, routable } = useSyncExternalStore<ModelDirectoryState>(
    directory.store.subscribe, directory.store.getSnapshot,
  )
  if (!ready || (!writable && presets.length === 0)) return null
  const locked = props.locked || pending !== null || routable === null
  const canSave = writable && current && !presets.some(p => sameChoice(p, current))
    && !describe(groups, current, t).unavailable
  const show = (start: 'list' | 'add') => {
    if (locked) return
    props.dismiss()
    open({ start, groups, current: current ?? undefined })
  }
  return (
    <div className="dsmp-menu" role="group" aria-label={t('presets')}>
      <style>{TITLE_STYLE + MENU_STYLE}</style>
      <div className="dsmp-actions">
        {canSave ? <button type="button" role="menuitem" disabled={locked} onClick={() => show('add')}
          title={t('saveCurrent')} aria-label={t('saveCurrent')}>
          <IconPlusOutlineRegular aria-hidden="true" size={16} /><span>{t('saveCurrent')}</span>
        </button> : <span className="dsmp-heading">{t('presets')}</span>}
        {(presets.length > 0 || !canSave) && <button type="button" role="menuitem" disabled={locked}
          onClick={() => show('list')} aria-label={t('manage')} title={t('manage')}>
          <IconSettingsOutlineRegular aria-hidden="true" size={16} />
        </button>}
      </div>
      {presets.length > 0 && <div className="dsmp-choices">
        {presets.map(p => {
          const checked = current !== null && sameChoice(current, p)
          const { title, detail, unavailable } = describe(groups, p, t)
          const label = [title, detail, unavailable].filter(Boolean).join(' · ')
          return (
            <button type="button" role="menuitemradio" key={choiceKey(p)} aria-checked={checked}
              disabled={locked || !!unavailable} title={label} aria-label={label}
              onClick={() => { void choosePreset(directory, p, props, t) }}>
              <span className="dsmp-copy">
                <span>{p.name ? <PresetTitle text={title} /> : title}</span>
                <span className="dsmp-caption">{unavailable ? `${unavailable} · ` : ''}{detail}</span>
              </span>
              {checked && <IconCheckOutlineRegular aria-hidden="true" size={16} />}
            </button>
          )
        })}
      </div>}
    </div>
  )
}

const MENU_STYLE = `
.dsmp-menu { display: flex; flex-direction: column; min-height: 0; border-top: .5px solid var(--dsw-alias-border-l1); margin-top: 3px; padding-top: 3px; }
/* Keep up to four 44px choices visible without squeezing the built-in rows. */
.dsmp-choices { min-height: 0; max-height: min(176px, 32dvh); overflow-y: auto; overscroll-behavior: contain; }
.dsmp-menu button { display: flex; width: 100%; box-sizing: border-box; align-items: center; gap: 6px; border: none; min-height: 34px;
  background: transparent; padding: 5px 7px; color: inherit; text-align: start; font: inherit; font-size: 13px; line-height: 18px;
  border-radius: var(--dsw-radius-md); cursor: pointer; }
.dsmp-menu button:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px; background: var(--dsw-alias-interactive-bg-hover); }
@media (hover: hover) { .dsmp-menu button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }
.dsmp-menu button:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active); }
.dsmp-menu button:disabled, .dsmp-menu button:disabled .dsmp-caption { color: var(--dsw-alias-label-dimmed); cursor: default; }
.dsmp-copy { display: flex; flex: 1; flex-direction: column; min-width: 0; }
.dsmp-copy > span, .dsmp-actions span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsmp-caption { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 16px; }
.dsmp-actions { display: flex; flex: none; align-items: center; }
.dsmp-actions button { width: auto; min-width: 0; }
.dsmp-actions > :first-child { flex: 1; }
.dsmp-heading { padding-inline: 7px; color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 16px; font-weight: 500; }
.dsmp-actions svg { flex: none; color: var(--dsw-alias-label-secondary); }
`
