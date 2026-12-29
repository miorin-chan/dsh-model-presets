import type {} from '@deepseek-ai/dsh-agent/types'
import type { ModelDirectory, ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  IconCheckOutlineRegular, IconChevronRightOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular,
  IconSettingsOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { NS, choiceKey, choosePreset, describe, sameChoice, sliderAvailable, type Preset } from './presets.js'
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

function ResetEntry(props: Props & { groups: ModelDirectoryState['groups']; target: Preset }) {
  const { directory, groups, locked, t, target } = props
  const { title, detail, unavailable } = describe(groups, target, t)
  const caption = [unavailable, title, detail].filter(Boolean).join(' · ')
  const heading = t('resetLastUsed')
  const label = `${heading} · ${caption}`
  return (
    <div className="dsmp-menu dsmp-top dsmp-reset">
      <button type="button" role="menuitem" disabled={locked || !!unavailable}
        title={label} aria-label={label}
        onClick={() => { void choosePreset(directory, target, props, t) }}>
        <span className="dsmp-copy">
          <span>{heading}</span>
          <span className="dsmp-caption">{caption}</span>
        </span>
        <IconRefreshOutlineRegular aria-hidden="true" size={16} />
      </button>
    </div>
  )
}

export function PresetMenu(props: Props) {
  const { directory, t, presetForm, open } = props
  const { ready, writable, presets, slider } = usePresets(presetForm)
  const { groups, current, pending, routable } = useSyncExternalStore<ModelDirectoryState>(
    directory.store.subscribe, directory.store.getSnapshot,
  )
  const lastUsed = props.useProjection('modelSelection')?.lastUsed
  const showPresets = ready && (writable || presets.length > 0)
  const resetTarget = lastUsed && current && !sameChoice(current, lastUsed) ? lastUsed : null
  if (!showPresets && !resetTarget) return null

  const locked = props.locked || pending !== null || routable === null
  const hasSlider = showPresets && sliderAvailable(slider, presets)
  const show = (start: 'list' | 'add') => {
    if (locked) return
    props.dismiss()
    open({ start, groups, current: current ?? undefined })
  }
  const manageLabel = t('manage')
  const manage = <button type="button" role="menuitem" disabled={locked} onClick={() => show('list')}
    aria-label={manageLabel} title={hasSlider ? undefined : manageLabel}>
    {hasSlider && <span>{manageLabel}</span>}
    <IconSettingsOutlineRegular aria-hidden="true" size={16} />
  </button>

  const canSave = !hasSlider && showPresets && writable && current && !presets.some(p => sameChoice(p, current))
    && !describe(groups, current, t).unavailable
  return <>
    <style>{MENU_STYLE}</style>
    {hasSlider ? (
      <div className="dsmp-menu dsmp-top dsmp-links" role="group" aria-label={t('presets')}>
        {manage}
        <SliderEntry {...props} />
      </div>
    ) : showPresets && (
      <div className="dsmp-menu dsmp-list" role="group" aria-label={t('presets')}>
        <div className="dsmp-actions">
          {canSave ? <button type="button" role="menuitem" disabled={locked} onClick={() => show('add')}
            title={t('saveCurrent')} aria-label={t('saveCurrent')}>
            <IconPlusOutlineRegular aria-hidden="true" size={16} /><span>{t('saveCurrent')}</span>
          </button> : <span className="dsmp-heading">{t('presets')}</span>}
          {(presets.length > 0 || !canSave) && manage}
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
    )}
    {resetTarget && <ResetEntry {...props} groups={groups} target={resetTarget} locked={locked} />}
  </>
}

const MENU_STYLE = `
.dsmp-menu { display: flex; flex-direction: column; min-height: 0; }
/* DSH appends options after its model and effort rows. Rotate trailing top sections
   as a unit, keeping the host's circular arrow-key sequence intact. */
[data-model-menu]:has(.dsmp-top) { reading-flow: flex-visual; }
.dsmp-top { order: -1; border-bottom: .5px solid var(--dsw-alias-border-l1); margin-bottom: 3px; padding-bottom: 3px; }
.dsmp-links { overflow-y: auto; overscroll-behavior: contain; }
.dsmp-reset { flex: none; }
.dsmp-list { border-top: .5px solid var(--dsw-alias-border-l1); margin-top: 3px; padding-top: 3px; }
/* Keep up to four 44px choices visible without squeezing the built-in rows. */
.dsmp-choices { min-height: 0; max-height: min(176px, 32dvh); overflow-y: auto; overscroll-behavior: contain; }
.dsmp-menu button { display: flex; width: 100%; box-sizing: border-box; align-items: center; gap: 6px; border: none; min-height: 34px;
  background: transparent; padding: 5px 7px; color: inherit; text-align: start; font: inherit; font-size: 13px; line-height: 18px;
  border-radius: var(--dsw-radius-md); cursor: pointer; }
.dsmp-menu button:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px; background: var(--dsw-alias-interactive-bg-hover); }
@media (hover: hover) { .dsmp-menu button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }
.dsmp-menu button:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active); }
.dsmp-top button { padding-inline: 8px; }
.dsmp-links button { padding-block: 0; line-height: 20px; }
.dsmp-copy { display: flex; flex: 1; flex-direction: column; min-width: 0; }
.dsmp-copy > span, .dsmp-actions span, .dsmp-links span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsmp-links span { flex: 1; }
.dsmp-top svg, .dsmp-actions svg { flex: none; color: var(--dsw-alias-label-secondary); }
.dsmp-links [data-model-menu-pane] svg { color: var(--dsw-alias-label-tertiary); }
.dsmp-caption { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 16px; }
.dsmp-menu button:disabled, .dsmp-menu button:disabled :is(.dsmp-caption, svg) { color: var(--dsw-alias-label-dimmed); cursor: default; }
.dsmp-actions { display: flex; flex: none; align-items: center; }
.dsmp-actions button { width: auto; min-width: 0; }
.dsmp-actions > :first-child { flex: 1; }
.dsmp-heading { padding-inline: 7px; color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 16px; font-weight: 500; }
@media (pointer: coarse) {
  /* In landscape, a fixed action row can consume all the space left for presets. */
  .dsmp-list { overflow-y: auto; overscroll-behavior: contain; }
  .dsmp-list .dsmp-choices { flex: none; max-height: none; overflow: visible; }
  .dsmp-actions button { min-width: 44px; justify-content: center; }
}
`
