import type { ModelDirectory, ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { IconCheckOutlineRegular, IconChevronRightOutlineRegular, IconPlusOutlineRegular, IconSettingsOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { NS, choiceKey, choosePreset, describe, sameChoice, sliderAvailable } from './presets.js'
import { usePresets, type PresetActions } from './overlay.js'

type Props = PropsRuntime<'conversation.input.model.options'> & PropsLocale<typeof NS> & PresetActions
  & { directory: ModelDirectory }

// The same menu surface survives drill-in and Back. Auto-enter only on its first root visit.
const visited = new WeakSet<Element>()

function SliderEntry({ openPane, t }: Props) {
  const entry = useRef<HTMLButtonElement>(null)
  const enter = () => openPane({ key: NS, title: t('slider') })
  useLayoutEffect(() => {
    const menu = entry.current?.closest('[role="menu"]')
    if (!menu || visited.has(menu) || menu.contains(menu.ownerDocument.activeElement)) return
    visited.add(menu)
    enter()
  }, [])
  return <button type="button" role="menuitem" ref={entry} data-model-menu-pane={NS} onClick={enter}>
    <span>{t('slider')}</span><IconChevronRightOutlineRegular size={12} aria-hidden="true" />
  </button>
}

export function PresetMenu(props: Props) {
  const { directory, t, presetForm, open } = props
  const { ready, writable, presets, slider } = usePresets(presetForm)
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
  if (sliderAvailable(slider, presets)) return (
    <div className="dsmp-menu dsmp-links" role="group" aria-label={t('presets')}>
      <style>{MENU_STYLE}</style>
      <SliderEntry {...props} />
      <button type="button" role="menuitem" disabled={locked} onClick={() => show('list')}>
        <span>{t('manage')}</span><IconSettingsOutlineRegular size={16} aria-hidden="true" />
      </button>
    </div>
  )
  return (
    <div className="dsmp-menu" role="group" aria-label={t('presets')}>
      <style>{MENU_STYLE}</style>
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
        {presets.map((p, i) => {
          const checked = current !== null && sameChoice(current, p)
          const { title, detail, unavailable } = describe(groups, p, t)
          const label = [title, detail, unavailable].filter(Boolean).join(' · ')
          return (
            <button type="button" role="menuitemradio" key={`${i}:${choiceKey(p)}`} aria-checked={checked}
              disabled={locked || !!unavailable} title={label} aria-label={label}
              onClick={() => { void choosePreset(directory, p, props, t) }}>
              <span className="dsmp-copy">
                <span>{title}</span>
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
.dsmp-copy > span, .dsmp-actions span, .dsmp-links span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsmp-links { overflow-y: auto; overscroll-behavior: contain; }
.dsmp-links span { flex: 1; }
.dsmp-links svg { flex: none; color: var(--dsw-alias-label-secondary); }
.dsmp-caption { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 16px; }
.dsmp-actions { display: flex; flex: none; align-items: center; }
.dsmp-actions button { width: auto; min-width: 0; }
.dsmp-actions > :first-child { flex: 1; }
.dsmp-heading { padding-inline: 7px; color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 16px; font-weight: 500; }
.dsmp-actions svg { flex: none; color: var(--dsw-alias-label-secondary); }
`
