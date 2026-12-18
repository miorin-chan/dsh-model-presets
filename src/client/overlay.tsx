import { useCallback, useSyncExternalStore } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Manager } from './manager.js'
import { NS, savePresets, type Groups, type Preset, type PresetForm } from './presets.js'
import { TITLE_STYLE } from './title.js'

export interface DialogRequest {
  start: 'list' | 'add'
  groups: Groups
  current?: Preset
}

export function createDialog() {
  let request: DialogRequest | null = null
  const listeners = new Set<() => void>()
  const set = (next: DialogRequest | null) => {
    request = next
    for (const notify of listeners) notify()
  }
  return {
    getSnapshot: () => request,
    subscribe: (notify: () => void) => {
      listeners.add(notify)
      return () => { listeners.delete(notify) }
    },
    open: (next: DialogRequest) => set(next),
    close: () => set(null),
  }
}

export interface PresetActions {
  presetForm: PresetForm
  open: (request: DialogRequest) => void
}

export function usePresets(form: PresetForm) {
  const subscribe = useCallback((listener: () => void) => form.subscribe(listener), [form])
  const snapshot = useSyncExternalStore(subscribe, () => form.getSnapshot())
  const save = useCallback((next: readonly Preset[], revision: number) => savePresets(form, next, revision), [form])
  const ready = snapshot.status === 'ready' && snapshot.revision !== undefined
  return {
    ready, writable: ready && snapshot.writable, revision: snapshot.revision ?? 0,
    presets: snapshot.value?.presets ?? [], save, status: snapshot.status,
  }
}

interface OverlayProps extends PropsLocale<typeof NS> {
  dialog: ReturnType<typeof createDialog>
  presetForm: PresetForm
}

export function PresetOverlay({ dialog, presetForm, t }: OverlayProps) {
  const request = useSyncExternalStore(dialog.subscribe, dialog.getSnapshot)
  if (!request) return null
  return <Editor request={request} presetForm={presetForm} dialog={dialog} t={t} />
}

function Editor({ request, presetForm, dialog, t }: OverlayProps & { request: DialogRequest }) {
  const { presets, revision, writable, save } = usePresets(presetForm)
  return <>
    <style>{TITLE_STYLE}</style>
    <Manager {...request} {...{ presets, revision, writable, save, t }} onClose={dialog.close} />
  </>
}
