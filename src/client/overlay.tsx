import { useCallback, useSyncExternalStore } from 'react'
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Manager } from './manager.js'
import { NS, savePresets, sliderAvailable, type Groups, type Preset, type PresetForm } from './presets.js'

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
    slider: snapshot.value?.usePresetSlider ?? true,
    presets: snapshot.value?.presets ?? [], save, status: snapshot.status,
  }
}

interface OverlayProps extends PropsLocale<typeof NS> {
  useSessions: UseSessions
  dialog: ReturnType<typeof createDialog>
  presetForm: PresetForm
}

export function PresetOverlay({ dialog, presetForm, t, useSessions }: OverlayProps) {
  const request = useSyncExternalStore(dialog.subscribe, dialog.getSnapshot)
  const { ready, presets, revision, writable, slider, save } = usePresets(presetForm)
  return <>
    {ready && sliderAvailable(slider, presets) && <style>{MENU_POSITION}</style>}
    {request && <Manager {...request} {...{ presets, revision, writable, slider, save, t, useSessions }} onClose={dialog.close} />}
  </>
}

// The host unmounts both preset slots when drilling into model, effort or team settings.
// Keep their shared surface anchored between the viewport gutters throughout navigation.
const MENU_POSITION = `
@supports (justify-self: anchor-center) {
  [data-model-menu][role] { left: 12px; right: 12px; justify-self: anchor-center; }
}
[data-model-menu]:has(.dsmp-compact, .dsmp-menu) {
  width: min(272px, calc(100vw - 24px));
}
`
