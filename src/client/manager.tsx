import { useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import {
  Button, IconPlusOutlineRegular, Modal, StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { Translate } from './labels.js'
import type { AcpSource } from './acp.js'
import { Editor, PositionPicker } from './manager-editor.js'
import { PresetList, Summary } from './manager-list.js'
import { RecentPresets } from './recent-presets.js'
import {
  describe, initialDraft, sameChoice, type Groups, type Preset, type SaveResult,
} from './presets.js'

interface ManagerProps {
  acp: AcpSource
  useSessions: UseSessions
  t: Translate
  groups: Groups
  presets: readonly Preset[]
  revision: number
  current?: Preset
  start: 'list' | 'add'
  writable: boolean
  slider: boolean
  save: (next: readonly Preset[], revision: number) => Promise<SaveResult>
  onClose: () => void
}

type Panel =
  | { kind: 'edit'; revision: number; index?: number; position?: number; preset?: Preset }
  | { kind: 'remove'; revision: number; index: number; preset: Preset }

type FocusTarget = 'add' | 'cancel' | 'editor' | {
  index: number
  action: 'edit' | 'remove' | 'drag'
}

/** The list always comes from the Settings form. Only the in-progress edit owns a copy. */
export function Manager({ t, groups, presets, revision, current, start, writable, slider, save, onClose, useSessions, acp }: ManagerProps) {
  const first = useMemo(() => initialDraft(groups, presets), [groups, presets])
  const [panel, setPanel] = useState<Panel | undefined>(() => start === 'add'
    ? { kind: 'edit', revision, preset: current ?? first } : undefined)
  const [error, setError] = useState<Exclude<SaveResult, 'ok'>>()
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const body = useRef<HTMLDivElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const focus = useRef<FocusTarget | undefined>(undefined)
  const formId = useId()

  // Modal owns entry and exit focus. Changes of view within it keep the same modal layer.
  useLayoutEffect(() => {
    const target = focus.current
    if (!target || busy) return
    focus.current = undefined
    const root = body.current
    let element: HTMLElement | null | undefined
    if (target === 'editor') element = root?.querySelector('[data-modal-autofocus]') ?? root?.querySelector('button:enabled')
    else if (target === 'add') element = addButton.current
    else if (target !== 'cancel') {
      const row = root?.querySelectorAll<HTMLElement>('[data-row-key]')[target.index]
      element = row?.querySelector(`[data-action="${target.action}"]:not(:disabled, [aria-disabled=true])`) ?? row?.querySelector('[data-action="edit"]:enabled')
    }
    if (!element || element.hasAttribute('disabled')) element = cancelButton.current ?? root
    element?.focus()
  })

  const locked = busy || !writable
  const editing = panel?.kind === 'edit'
  const deleting = panel?.kind === 'remove'
  const draft = editing ? panel.preset ?? first : undefined
  const duplicate = editing && draft ? presets.findIndex((item, index) => index !== panel.index && sameChoice(item, draft)) : -1
  const position = editing && panel.index !== undefined ? panel.position ?? panel.index : undefined
  const conflict = panel && (panel.revision !== revision || error === 'conflict')
  const validation = !writable ? t('readOnly') : conflict ? t('conflict')
    : duplicate >= 0 ? t('duplicateAt', { index: duplicate + 1 }) : editing && !draft ? t('unavailable')
      : draft && describe(groups, draft, t).unavailable
  const problem = busy ? undefined : validation ?? (error && t(error))

  function changeDraft(preset: Preset) {
    if (!editing || locked || conflict) return
    setError(undefined)
    setPanel({ ...panel, preset })
  }

  function show(next: Panel | undefined, target: FocusTarget) {
    focus.current = target
    setError(undefined)
    setPanel(next)
  }

  function close() {
    if (submitting.current) return
    if (!panel || start === 'add') return onClose()
    show(undefined, panel.index === undefined || conflict ? 'add' : { index: panel.index, action: panel.kind })
  }

  async function commit(next: readonly Preset[], expected: number, target: FocusTarget, fallback = target) {
    if (locked || submitting.current) return
    if (expected !== revision) return setError('conflict')
    submitting.current = true
    setBusy(true)
    setError(undefined)
    let result: SaveResult
    try {
      result = await save(next, expected)
    } catch {
      result = 'saveFailed'
    } finally {
      submitting.current = false
      setBusy(false)
    }
    if (result !== 'ok') {
      focus.current = editing ? 'editor' : deleting ? 'cancel' : fallback
      return setError(result)
    }
    if (start === 'add') return onClose()
    show(undefined, target)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!panel || locked || validation) return
    const { index, revision: expected } = panel
    if (deleting) {
      const next = presets.filter((_, i) => i !== panel.index)
      const neighbor = Math.min(panel.index, next.length - 1)
      void commit(next, expected, neighbor >= 0 ? { index: neighbor, action: 'edit' } : 'add')
    } else if (draft) {
      if (position === undefined) {
        void commit([...presets, draft], expected, { index: presets.length, action: 'edit' })
        return
      }
      const next = presets.filter((_, i) => i !== index)
      next.splice(position, 0, draft)
      void commit(next, expected, { index: position, action: 'edit' })
    }
  }

  async function move(from: number, to: number, expected: number) {
    if (expected !== revision) return setError('conflict')
    if (from === to || !presets[from] || !presets[to]) return
    const next = [...presets]
    next.splice(from, 1)
    next.splice(to, 0, presets[from])
    await commit(next, expected, { index: to, action: 'drag' }, { index: from, action: 'drag' })
  }

  const footer = <div className="dsmp-footer">
    {problem && <div className="dsmp-issue" role="alert">{problem}</div>}
    {busy && <StateDot state="ongoing" />}
    {panel && <Button ref={cancelButton} variant="outline" data-modal-autofocus={deleting || !writable || !first ? '' : undefined}
      onClick={close} disabled={busy}>{t('cancel')}</Button>}
    {/* A click that opens an editor must not reuse the new form's submit button. */}
    {panel ? (
      <Button key="submit" type="submit" form={formId} variant={deleting ? 'outline' : 'primary'}
        className={deleting ? 'dsmp-danger' : undefined} disabled={locked || !!validation}>
        {t(deleting ? 'remove' : 'save')}
      </Button>
    ) : writable && (
      <Button key="add" type="button" ref={addButton} variant="primary" data-modal-autofocus={writable && first ? '' : undefined}
        icon={<IconPlusOutlineRegular size={16} />} disabled={locked || !first}
        onClick={() => show({ kind: 'edit', revision, preset: first }, 'editor')}>{t('add')}</Button>
    )}
  </div>
  const title = !panel ? 'manage' : deleting ? 'removeConfirm' : panel.index === undefined ? 'addPreset' : 'editPreset'
  const agent = groups[0]?.id === undefined ? groups[0]?.name : undefined
  return <Modal open title={agent ? `${t(title)} · ${agent}` : t(title)} closeLabel={t('close')} tone={deleting ? 'warning' : undefined}
    onClose={close} className="dsmp-manager" contentClassName="dsmp-content scrollable" footer={footer}>
    <style>{MANAGER_STYLE}</style>
    <div ref={body} className="dsmp-body" tabIndex={-1} aria-busy={busy}>
      {!panel ? (
        <PresetList t={t} groups={groups} presets={presets} revision={revision} locked={locked} slider={slider} move={move}
          edit={index => show({ kind: 'edit', revision, index, preset: presets[index] }, 'editor')}
          remove={index => show({ kind: 'remove', revision, index, preset: presets[index] }, 'cancel')} />
      ) : (
        <form className="dsmp-fields" id={formId} onSubmit={submit}>
          {deleting ? <Summary {...describe(groups, panel.preset, t)} /> : draft && <>
            {panel.index === undefined && <RecentPresets mode="draft" {...{ t, groups, presets, useSessions, acp }}
              selected={draft} disabled={locked || !!conflict} choose={changeDraft} />}
            <Editor t={t} groups={groups} value={draft} locked={locked || !!conflict} change={changeDraft} />
            {position !== undefined && <PositionPicker t={t} groups={groups} locked={locked || !!conflict}
              slider={slider} others={presets.filter((_, i) => i !== panel.index)} position={position}
              change={position => { if (!conflict) setError(undefined); setPanel({ ...panel, position }) }} />}
          </>}
        </form>
      )}
    </div>
  </Modal>
}

const MANAGER_STYLE = `
.dsmp-manager[role=dialog] { width: min(440px, 100%); max-height: 100%; }
.dsmp-manager .dsmp-content { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.dsmp-body { position: relative; container-type: inline-size; min-width: 0; color: var(--dsw-alias-label-primary); }
.dsmp-fields, .dsmp-field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.dsmp-field { gap: 5px; font-size: 13px; line-height: 20px; }
.dsmp-field .dsmp-anchor, .dsmp-field .dsmp-choice { min-width: 0; width: 100%; }
.dsmp-field .dsmp-choice { height: 32px; font-size: 13px; justify-content: space-between; }
.dsmp-choice > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsmp-choice > svg { flex: none; }
.dsmp-body:has(.dsmp-rows) { max-height: min(54dvh, 520px); overflow-y: auto; overscroll-behavior: contain;
  margin: -10px -20px; padding: 10px 12px; overflow-anchor: none; }
.dsmp-row { display: flex; position: relative; align-items: center; gap: 4px; padding-inline: 4px;
  border-radius: var(--dsw-radius-md); color: var(--dsw-alias-label-secondary); }
.dsmp-grip { display: grid; place-items: center; flex: none; width: 24px; height: 36px; border-radius: var(--dsw-radius-sm);
  color: var(--dsw-alias-label-tertiary); touch-action: none; cursor: grab; user-select: none; }
.dsmp-grip[aria-disabled=true] { cursor: default; touch-action: auto; }
.dsmp-edit { min-width: 0; flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 4px; background: transparent; border: 0; border-radius: var(--dsw-radius-sm); text-align: start;
  font: inherit; color: inherit; cursor: pointer; }
.dsmp-edit:disabled { cursor: default; }
.dsmp-edit svg { flex: none; }
.dsmp-row .dsmp-remove { flex: none; width: 28px; padding: 0; color: inherit; }
.dsmp-grip:focus-visible, .dsmp-edit:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }
@media (hover: hover) and (pointer: fine) {
  .dsmp-row:not(:hover, :focus-within) :is(.dsmp-edit svg, .dsmp-remove) { opacity: 0; }
  .dsmp-rows:not(:has([data-dragging])) .dsmp-row:has(.dsmp-edit:enabled):hover { background: var(--dsw-alias-interactive-bg-hover); }
  .dsmp-grip[aria-disabled=false]:hover { color: var(--dsw-alias-label-primary); }
  .dsmp-row .dsmp-remove:enabled:hover { color: var(--dsw-alias-state-error-primary); }
}
.dsmp-row:has(.dsmp-edit:enabled:active) { background: var(--dsw-alias-interactive-bg-active); }
.dsmp-row[data-dragging] { z-index: 1; background: var(--dsw-alias-bg-layer-2); box-shadow: var(--dsw-elevation-prominent); }
.dsmp-row[data-dragging] .dsmp-grip { color: var(--dsw-alias-state-business-primary); cursor: grabbing; }
.dsmp-rows:has([data-dragging]) :is(.dsmp-edit svg, .dsmp-remove) { opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .dsmp-rows:has([data-dragging]) .dsmp-row:not([data-dragging]) { transition: transform 145ms ease-out; }
}
.dsmp-summary { display: flex; min-width: 0; flex-direction: column; }
.dsmp-summary, .dsmp-empty { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.dsmp-order-hint { margin: 0 0 6px; padding-inline: 8px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.dsmp-summary-title { font-size: 13.5px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsmp-issue { font-size: 12px; line-height: 18px; overflow-wrap: anywhere; color: var(--dsw-alias-state-error-primary); }
.dsmp-footer { width: 100%; display: flex; justify-content: flex-end; align-items: center; flex-wrap: wrap; gap: 8px; }
.dsmp-footer .dsmp-issue { width: 100%; }
.dsmp-manager .dsmp-danger { color: var(--dsw-alias-state-error-primary);
  --dsh-button-outline-color: color-mix(in srgb, currentColor 30%, transparent);
  --dsw-alias-interactive-bg-hover: color-mix(in srgb, currentColor 8%, transparent); }
@media (pointer: coarse) {
  .dsmp-grip, .dsmp-row .dsmp-remove { width: 36px; height: 40px; }
}
`
