import { useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ModelDirectory, ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import { IconCheckOutlineRegular, IconChevronRightOutlineRegular, IconPlusOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { NS, choiceKey, choosePreset, compactCaption, describe, sameChoice, sliderAvailable } from './presets.js'
import { type PresetActions, usePresets } from './overlay.js'
import { PresetSlider } from './slider.js'
import { TeamButton, type TeamControls } from './team.js'

type Props = PropsRuntime<'conversation.input.model.pane'> & PropsLocale<typeof NS> & PresetActions
  & { directory: ModelDirectory; team: TeamControls }

export function CompactPane(props: Props) {
  const form = usePresets(props.presetForm)
  const state = useSyncExternalStore<ModelDirectoryState>(props.directory.store.subscribe, props.directory.store.getSnapshot)
  const active = form.ready && sliderAvailable(form.slider, form.presets)
  useLayoutEffect(() => { if (!active) props.dismiss() }, [active])
  if (!active) return null
  return <Panel key={`${props.sessionId}:${form.revision}`} {...props} form={form} state={state} />
}

function Panel(props: Props & { form: ReturnType<typeof usePresets>; state: ModelDirectoryState }) {
  const { directory, t, state, form, presetForm, open, dismiss } = props
  const { current, groups, pending } = state
  const { presets, writable } = form
  const [list, setList] = useState(false)
  const [preview, setPreview] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const locked = props.locked || pending !== null || state.routable === null
  const choice = pending ?? current
  const index = choice ? presets.findIndex(p => sameChoice(p, choice)) : -1
  const rows = presets.map(p => {
    const row = describe(groups, p, t)
    return { ...row, disabled: !!row.unavailable, label: [row.title, row.detail, row.unavailable].filter(Boolean).join(' · ') }
  })
  const shown = preview === null ? choice : presets[preview]
  const caption = shown ? compactCaption(groups, shown, t) : { model: t('model'), level: t('noEffort') }
  const level = (preview === null ? undefined : rows[preview]?.unavailable) ?? caption.level
  const canSave = writable && !locked && current && index < 0 && !describe(groups, current, t).unavailable
  const identity = current && choiceKey(current)
  useLayoutEffect(() => { setPreview(null) }, [identity, locked])
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const target = list ? element.querySelector<HTMLElement>('[aria-checked="true"]:enabled')
      ?? element.querySelector<HTMLElement>('[role="menuitemradio"]:enabled')
      : element.querySelector<HTMLElement>('[role="slider"][tabindex="0"]')
    ;(target ?? element.querySelector('button:enabled'))?.focus({ preventScroll: !list })
  }, [list])

  function saveCurrent() {
    if (!canSave) return
    dismiss()
    open({ start: 'add', groups, current })
  }
  function manual() {
    // DSH's detail pane has no back callback. Send its documented Escape from our own control.
    root.current?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  }
  function commit(i: number) {
    const live = presetForm.getSnapshot()
    const route = directory.store.getSnapshot().current
    if (live.revision !== form.revision || live.status !== 'ready' || (route && choiceKey(route)) !== identity) return
    if (!presets[i] || rows[i].disabled || locked) return
    if (list) setList(false)
    void choosePreset(directory, presets[i], { locked, dismiss: () => {}, reportFailure: props.reportFailure }, t)
  }
  function navigate(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && list) {
      event.preventDefault()
      event.stopPropagation()
      setList(false)
      return
    }
    const arrows = ['ArrowDown', 'ArrowUp']
    if (event.key !== 'Tab' && !arrows.includes(event.key)) return
    const controls = [...event.currentTarget.querySelectorAll<HTMLElement>(
      'button:enabled:not([aria-disabled=true]), button:focus, [role="slider"][tabindex="0"]',
    )]
    const active = controls.indexOf(event.target as HTMLElement)
    const step = event.shiftKey || event.key === 'ArrowUp' ? -1 : 1
    if (event.key === 'Tab' && !controls[active + step]) return
    event.preventDefault()
    event.stopPropagation()
    controls[(active + step + controls.length) % controls.length]?.focus()
  }

  return <div className="dsmp-compact" ref={root} onKeyDown={navigate} aria-busy={pending !== null}>
    <style>{STYLE}</style>
    {list ? <>
      <button className="dsmp-back" type="button" onClick={() => setList(false)}>‹ {t('back')}</button>
      <div role="menu" aria-label={t('presets')}>
        {rows.map((row, i) => <button type="button" className="dsmp-option" key={choiceKey(presets[i])}
          role="menuitemradio" aria-checked={index === i} disabled={locked || row.disabled}
          title={row.label} aria-label={row.label} onClick={() => commit(i)}>
          <span><bdi>{row.title}</bdi><small>{[row.unavailable, row.detail].filter(Boolean).join(' · ')}</small></span>
          {index === i && <IconCheckOutlineRegular size={16} aria-hidden="true" />}
        </button>)}
      </div>
    </> : <div className="dsmp-card">
      <div className="dsmp-head">
        <button type="button" className="dsmp-icon" title={`${t('manual')} · ${t('manage')}`}
          aria-label={`${t('manual')} · ${t('manage')}`} onClick={manual}>
          <svg className="dsmp-manual" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 6h4m4 0h8M2 14h8m4 0h4"/><circle cx="8" cy="6" r="2"/><circle cx="12" cy="14" r="2"/></svg>
        </button>
        <div className="dsmp-center">
          <button type="button" className="dsmp-effort" title={`${level} · ${t('manual')}`}
            aria-label={`${level} · ${t('manual')}`} onClick={manual}>
            <bdi>{level}</bdi>
          </button>
          <button type="button" className="dsmp-name" title={`${caption.model} · ${t('presets')}`}
            aria-label={`${caption.model} · ${t('presets')}`} onClick={() => { setPreview(null); setList(true) }}>
            <bdi>{caption.model}</bdi><IconChevronRightOutlineRegular size={12} aria-hidden="true" />
          </button>
        </div>
        <TeamButton {...props} locked={locked} />
      </div>
      {canSave && preview === null && <button className="dsmp-add" type="button" onClick={saveCurrent}
        title={t('saveCurrent')} aria-label={t('saveCurrent')}><IconPlusOutlineRegular size={14} aria-hidden="true" /></button>}
      <PresetSlider selectionKey={identity} items={rows} disabled={locked} selected={index} label={t('slider')}
        unmatched={t('unmatched')} onPreview={setPreview} onCommit={commit} />
      <span role="status" className="dsmp-sr">
        {preview !== null ? [t('preview'), rows[preview]?.label, t('step', { index: preview + 1, count: rows.length })].join(' · ') : ''}
      </span>
    </div>}
  </div>
}

const STYLE = `
.dsmp-compact { color: var(--dsw-alias-label-primary); --dsmp-accent: var(--dsw-alias-state-business-primary, var(--dsw-alias-link)); }
/* Give only the choices the space left below Back inside the native detail pane. */
[data-model-menu] > :has(.dsmp-back), .dsmp-compact:has(.dsmp-back) { display: flex; flex-direction: column; min-height: 0; }
.dsmp-compact [role=menu] { overflow-y: auto; overscroll-behavior: contain; }
.dsmp-compact button { display: flex; align-items: center; justify-content: center; gap: 3px; cursor: pointer;
  border: 0; padding: 0; background: transparent; color: inherit; font: inherit; border-radius: var(--dsw-radius-sm); min-width: 0; }
.dsmp-compact button:disabled { cursor: default; }
/* Keep the team shortcut's colors steady while a model change briefly locks the panel. */
.dsmp-compact[aria-busy=false] button:disabled, .dsmp-compact .dsmp-option:disabled { color: var(--dsw-alias-label-dimmed); }
.dsmp-compact button:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, currentColor); outline-offset: -2px; }
@media (hover: hover) { .dsmp-compact button:enabled:hover { background: var(--dsw-alias-interactive-bg-hover); } }
.dsmp-card { --side-width: 28px; --effort-height: 26px; --name-height: 22px; position: relative; padding: 4px 8px; }
.dsmp-head { display: grid; grid-template-columns: var(--side-width) minmax(0, 1fr) var(--side-width); align-items: start;
  --dsmp-accent-text: color-mix(in srgb, var(--dsmp-accent) 72%, var(--dsw-alias-label-primary)); }
.dsmp-head .dsmp-icon, .dsmp-compact .dsmp-add { width: var(--side-width); height: var(--effort-height); color: var(--dsw-alias-label-secondary); }
.dsmp-head .dsmp-icon[aria-pressed=true] {
  color: var(--dsmp-accent-text);
  background: color-mix(in srgb, var(--dsmp-accent) 14%, transparent); }
.dsmp-compact[aria-busy=false] .dsmp-icon[aria-pressed=true]:disabled { background: color-mix(in srgb, var(--dsmp-accent) 8%, transparent); }
.dsmp-head .dsmp-icon[aria-busy=true] { cursor: progress; }
@media (hover: hover) { .dsmp-head .dsmp-icon[aria-pressed=true]:enabled:hover { background: color-mix(in srgb, var(--dsmp-accent) 22%, transparent); } }
.dsmp-head svg, .dsmp-option svg { flex: none; }
.dsmp-manual { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; }
.dsmp-card .dsmp-add { position: absolute; inset-inline-end: 8px; top: calc(4px + var(--effort-height)); height: var(--name-height); }
.dsmp-center { display: flex; flex-direction: column; align-items: center; min-width: 0; }
.dsmp-center button { max-width: 100%; padding-inline: 4px; }
.dsmp-center .dsmp-effort { height: var(--effort-height); font-size: 15px; line-height: 20px; font-weight: 500;
  color: var(--dsmp-accent-text); }
.dsmp-center .dsmp-name { box-sizing: border-box; height: var(--name-height); padding-inline-start: 19px;
  font-size: 13px; line-height: 18px; font-weight: 400; color: var(--dsw-alias-label-secondary); }
.dsmp-compact bdi, .dsmp-compact small { display: block; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.dsmp-compact .dsmp-back { align-self: start; flex: none; height: 30px; padding-inline: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsmp-compact .dsmp-option { width: 100%; text-align: start; padding: 5px 8px; font-size: 13px; line-height: 18px; }
.dsmp-option span { min-width: 0; flex: 1; }
.dsmp-option small { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsmp-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (pointer: coarse) {
  .dsmp-card { --side-width: 44px; --effort-height: 44px; --name-height: 44px; }
  .dsmp-center button { min-width: 44px; }
  .dsmp-compact .dsmp-back, .dsmp-compact .dsmp-slider { height: 44px; }
  .dsmp-center .dsmp-effort { font-size: 17px; }
  .dsmp-center .dsmp-name, .dsmp-compact .dsmp-back { font-size: 14px; }
  .dsmp-compact button:enabled:active { background: var(--dsw-alias-interactive-bg-active); }
}
`
