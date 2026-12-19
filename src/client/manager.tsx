import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import {
  Button, IconPlusOutlineRegular, Modal, StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { Translate } from './labels.js'
import { Editor, PositionPicker } from './manager-editor.js'
import { PresetList, Summary } from './manager-list.js'
import {
  choiceKey, describe, sameChoice, type Groups, type Preset, type SaveResult,
} from './presets.js'

interface ManagerProps {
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
  preset: Preset
  action: 'edit' | 'remove' | 'moveUp' | 'moveDown'
}

/** The list always comes from the Settings form. Only the in-progress edit owns a copy. */
export function Manager({ t, groups, presets, revision, current, start, writable, slider, save, onClose }: ManagerProps) {
  const firstGroup = groups.find(group => group.models.length)
  const first: Preset | undefined = firstGroup && { provider: firstGroup.id, model: firstGroup.models[0].id }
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
    if (target === 'editor') element = root?.querySelector('[data-modal-autofocus], button:enabled')
    else if (target === 'add') element = addButton.current
    else if (target !== 'cancel') {
      const row = Array.from(root?.querySelectorAll<HTMLElement>('[data-row-key]') ?? [])
        .find(item => item.dataset.rowKey === choiceKey(target.preset))
      element = row?.querySelector(`[data-action="${target.action}"]:enabled`) ?? row?.querySelector('[data-action="edit"]:enabled')
    }
    if (!element || element.hasAttribute('disabled')) element = cancelButton.current
    element?.focus()
  })

  const locked = busy || !writable
  const editing = panel?.kind === 'edit'
  const deleting = panel?.kind === 'remove'
  const draft = editing ? panel.preset ?? first : undefined
  const duplicate = editing && draft ? presets.findIndex((item, index) => index !== panel.index && sameChoice(item, draft)) : -1
  const position = editing ? panel.position ?? panel.index ?? presets.length : undefined
  const conflict = panel && (panel.revision !== revision || error === 'conflict')
  const validation = !writable ? t('readOnly') : conflict ? t('conflict')
    : duplicate >= 0 ? t('duplicateAt', { index: duplicate + 1 }) : editing && !draft ? t('unavailable')
      : draft && describe(groups, draft, t).unavailable
  const problem = busy ? undefined : validation ?? (error && t(error))

  function show(next: Panel | undefined, target: FocusTarget) {
    focus.current = target
    setError(undefined)
    setPanel(next)
  }

  function close() {
    if (submitting.current) return
    if (!panel || start === 'add') return onClose()
    const original = panel.index === undefined || conflict ? undefined : presets[panel.index]
    show(undefined, original ? { preset: original, action: panel.kind } : 'add')
  }

  async function commit(next: readonly Preset[], expected: number, target: FocusTarget) {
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
      focus.current = editing ? 'editor' : deleting ? 'cancel' : target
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
      const neighbor = next[panel.index] ?? next[panel.index - 1]
      void commit(next, expected, neighbor ? { preset: neighbor, action: 'edit' } : 'add')
    } else if (draft && position !== undefined) {
      const next = presets.filter((_, i) => i !== index)
      next.splice(position, 0, draft)
      void commit(next, expected, { preset: draft, action: 'edit' })
    }
  }

  function move(from: number, to: number, expected: number) {
    if (expected !== revision) return setError('conflict')
    if (from === to || !presets[from] || !presets[to]) return
    const next = [...presets]
    next.splice(from, 1)
    next.splice(to, 0, presets[from])
    void commit(next, expected, { preset: presets[from], action: to < from ? 'moveUp' : 'moveDown' })
  }

  const footer = <div className="dsmp-footer">
    {problem && <div className="dsmp-issue" role="alert">{problem}</div>}
    {busy && <StateDot state="ongoing" />}
    <Button ref={cancelButton} variant="outline" data-modal-autofocus={deleting || !writable || !first ? '' : undefined}
      onClick={close} disabled={busy}>{t(panel ? 'cancel' : 'close')}</Button>
    {/* A click that opens an editor must not reuse the new form's submit button. */}
    {panel ? (
      <Button key="submit" type="submit" form={formId} variant={deleting ? 'outline' : 'primary'}
        className={deleting ? 'dsmp-danger' : undefined} disabled={locked || !!validation}>
        {t(deleting ? 'remove' : 'save')}
      </Button>
    ) : (
      <Button key="add" type="button" ref={addButton} variant="primary" data-modal-autofocus={writable && first ? '' : undefined}
        icon={<IconPlusOutlineRegular size={16} />} disabled={locked || !first}
        onClick={() => show({ kind: 'edit', revision, preset: first }, 'editor')}>{t('add')}</Button>
    )}
  </div>
  const title = !panel ? 'manage' : deleting ? 'removeConfirm' : panel.index === undefined ? 'addPreset' : 'editPreset'
  return <Modal open title={t(title)} closeLabel={t('close')} tone={deleting ? 'warning' : undefined}
    onClose={close} className="dsmp-manager" contentClassName="dsmp-content scrollable" footer={footer}>
    <style>{MANAGER_STYLE}</style>
    <div ref={body} className="dsmp-body" aria-busy={busy}>
      {slider && !panel && presets.length > 0 && <div className="dsmp-order-hint">{t('orderHint')}</div>}
      {!panel ? (
        <PresetList t={t} groups={groups} presets={presets} revision={revision} locked={locked} move={move}
          edit={index => show({ kind: 'edit', revision, index, preset: presets[index] }, 'editor')}
          remove={index => show({ kind: 'remove', revision, index, preset: presets[index] }, 'cancel')} />
      ) : (
        <form className="dsmp-fields" id={formId} onSubmit={submit}>
          {deleting ? <Summary {...describe(groups, panel.preset, t)} /> : draft && <>
            <Editor t={t} groups={groups} value={draft} locked={locked}
              change={preset => { if (!conflict) setError(undefined); setPanel({ ...panel, preset }) }} />
            {slider && position !== undefined && <PositionPicker t={t} groups={groups} locked={locked || !!conflict}
              others={presets.filter((_, i) => i !== panel.index)} position={position}
              change={position => { if (!conflict) setError(undefined); setPanel({ ...panel, position }) }} />}
          </>}
        </form>
      )}
    </div>
  </Modal>
}

const MANAGER_STYLE = `
.dsmp-manager[role=dialog] { width: min(500px, 100%); max-height: 100%; }
.dsmp-manager .dsmp-content { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.dsmp-body { position: relative; container-type: inline-size; min-width: 0; color: var(--dsw-alias-label-primary); }
.dsmp-fields, .dsmp-field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.dsmp-field { gap: 5px; font-size: 13px; line-height: 20px; }
.dsmp-field .dsmp-anchor, .dsmp-field .dsmp-choice { min-width: 0; width: 100%; }
.dsmp-field .dsmp-choice { height: 32px; font-size: 13px; justify-content: space-between; }
.dsmp-choice > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsmp-choice > svg { flex: none; }
.dsmp-row { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 6px 8px;
  position: relative; align-items: center; padding-block: 10px; }
.dsmp-row + .dsmp-row { border-top: 0.5px solid var(--dsw-alias-border-l1); }
.dsmp-grip { display: flex; align-items: center; min-height: 28px; color: var(--dsw-alias-label-tertiary); }
.dsmp-grip[draggable=true] { cursor: grab; user-select: none; }
.dsmp-grip[draggable=false] { opacity: 0.4; }
.dsmp-row[data-dragging] { opacity: 0.45; }
.dsmp-drag-preview { background: var(--dsw-alias-bg-layer-2); }
.dsmp-row[data-drop]::after { content: ''; position: absolute; inset-inline: 0; height: 2px;
  background: var(--dsw-alias-state-business-primary); pointer-events: none; }
.dsmp-row[data-drop=after]::after { bottom: 0; }
.dsmp-row[data-drop=before]::after { top: 0; }
.dsmp-summary, .dsmp-empty { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.dsmp-order-hint { margin-block-start: 5px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dsmp-summary-title { font-size: 13.5px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsmp-issue { font-size: 12px; line-height: 18px; overflow-wrap: anywhere; color: var(--dsw-alias-state-error-primary); }
.dsmp-row-actions { display: flex; flex-wrap: wrap; }
.dsmp-row-actions button { width: 28px; padding: 0; color: var(--dsw-alias-label-secondary); }
.dsmp-footer { width: 100%; display: flex; justify-content: flex-end; align-items: center; flex-wrap: wrap; gap: 8px; }
.dsmp-footer .dsmp-issue { width: 100%; }
.dsmp-manager .dsmp-danger { color: var(--dsw-alias-state-error-primary);
  --dsh-button-outline-color: color-mix(in srgb, currentColor 30%, transparent);
  --dsw-alias-interactive-bg-hover: color-mix(in srgb, currentColor 8%, transparent); }
@container (max-width: 360px) {
  .dsmp-row { grid-template-columns: 18px minmax(0, 1fr); }
  .dsmp-row-actions { grid-column: 2; }
}
@media (pointer: coarse) { .dsmp-row-actions button { width: 34px; height: 34px; } }
`
