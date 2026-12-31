import { useCallback, useMemo, useSyncExternalStore } from 'react'
import type { UseSessions } from '@deepseek-ai/dsh-client-ui-session/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Manager } from './manager.js'
import { ConfirmTeamOff, type TeamControls } from './team.js'
import { NS, presetsFor, savePresets, type Groups, type Preset, type PresetForm } from './presets.js'
import type { AcpSource } from './acp.js'

interface EditorRequest {
  start: 'list' | 'add'
  groups: Groups
  current?: Preset
}

type DialogRequest = EditorRequest | { start: 'disableTeam'; team: TeamControls }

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

export function usePresets(form: PresetForm, profileId?: string) {
  const subscribe = useCallback((listener: () => void) => form.subscribe(listener), [form])
  const snapshot = useSyncExternalStore(subscribe, () => form.getSnapshot())
  const save = useCallback((next: readonly Preset[], revision: number) => savePresets(form, next, revision, profileId), [form, profileId])
  const ready = snapshot.status === 'ready' && snapshot.revision !== undefined
  const presets = useMemo(() => presetsFor(snapshot.value, profileId), [snapshot.value, profileId])
  return {
    ready, writable: ready && snapshot.writable, revision: snapshot.revision ?? 0,
    slider: snapshot.value?.usePresetSlider ?? true,
    presets, config: snapshot.value, save, status: snapshot.status,
  }
}

interface OverlayProps extends PropsLocale<typeof NS> {
  acp: AcpSource
  useSessions: UseSessions
  dialog: ReturnType<typeof createDialog>
  presetForm: PresetForm
}

export function PresetOverlay(props: OverlayProps) {
  const { dialog } = props
  const request = useSyncExternalStore(dialog.subscribe, dialog.getSnapshot)
  return <>
    <style>{MENU_POSITION}</style>
    {request?.start === 'disableTeam'
      ? <ConfirmTeamOff team={request.team} close={dialog.close} />
      : request && <Editor {...props} request={request} />}
  </>
}

function Editor({ request, presetForm, dialog, t, useSessions, acp }: OverlayProps & { request: EditorRequest }) {
  const group = request.groups[0]
  const profileId = group?.id === undefined ? group?.profileId : undefined
  const { presets, revision, writable, slider, save } = usePresets(presetForm, profileId)
  return <Manager {...request} {...{ presets, revision, writable, slider, save, t, useSessions, acp }} onClose={dialog.close} />
}

// The host unmounts both preset slots when drilling into model, effort or team settings.
// Keep their shared surface anchored between the viewport gutters throughout navigation.
const MENU_POSITION = `
@supports (position-area: top span-all) {
  /* Let the card straddle the trigger. Trying each side separately can send it to the viewport top. */
  [data-model-menu][role] {
    --dsmp-top: max(12px, var(--dsh-frame-overlay-top, 12px));
    position-area: top span-all;
    position-try-fallbacks: flip-block;
    justify-self: anchor-center;
    margin: var(--dsmp-top) 12px 8px;
    max-height: min(360px, 100% - var(--dsmp-top) - 8px);
  }
}
[data-model-menu]:has(.dsmp-compact, .dsmp-links) {
  width: min(272px, calc(100vw - 24px));
}
@media (pointer: coarse) {
  [data-model-menu][role] { width: min(344px, calc(100vw - 24px)); }
  [data-model-menu] :is([role=menuitem], [role=menuitemradio]) { min-height: 44px; }
}
`
