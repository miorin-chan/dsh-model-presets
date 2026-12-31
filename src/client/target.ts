import { useRef, useSyncExternalStore } from 'react'
import type { ModelDirectory, ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import { acpChoice, acpGroup, acpPreset, type AcpTarget } from './acp.js'
import type { Translate } from './labels.js'
import type { PresetActions } from './overlay.js'
import { choosePreset, describe, sameChoice, type Groups, type Preset } from './presets.js'

interface Controls extends PresetActions {
  t: Translate
  locked: boolean
  dismiss: () => void
  reportFailure: (message: string) => void
}

export interface Target extends Controls {
  profileId?: string
  groups: Groups
  current: Preset | null
  pending: boolean
  preview: Preset | null
  liveChoice: () => Preset | null
  choose: (preset: Preset, dismiss: boolean) => void
  back?: () => void
  conflict?: string
}

export function useNativeTarget(props: Controls & { directory: ModelDirectory }): Target {
  const { directory } = props
  const { groups, current, pending, routable } = useSyncExternalStore<ModelDirectoryState>(
    directory.store.subscribe, directory.store.getSnapshot,
  )
  return {
    ...props, groups, current, pending: pending !== null, preview: pending ?? current,
    locked: props.locked || pending !== null || routable === null,
    liveChoice: () => directory.store.getSnapshot().current,
    choose: (preset, dismiss) => {
      void choosePreset(directory, preset, { ...props, dismiss: dismiss ? props.dismiss : () => {} }, props.t)
    },
  }
}

export function useAcpTarget(target: AcpTarget, actions: PresetActions & { t: Translate }): Target {
  const applying = useRef(false)
  const { t } = actions
  const { profileId, profileLabel, catalog, pending, back, dismiss, reportFailure, conflict } = target
  const groups = [acpGroup(profileId, profileLabel, catalog)]
  const current = target.current ? acpPreset(target.current) : null
  const locked = pending || target.locked
  return {
    ...actions, groups, profileId, current, preview: current, pending, locked, back, dismiss, reportFailure, conflict,
    liveChoice: () => current,
    async choose(preset, close) {
      if (locked || applying.current || describe(groups, preset, t).unavailable) return
      if (close) dismiss()
      if (!conflict && current && sameChoice(current, preset)) return
      applying.current = true
      try {
        await target.apply(acpChoice(preset))
      } catch (error) {
        reportFailure(t('switchFailed', { message: error instanceof Error ? error.message : String(error) }))
      } finally {
        applying.current = false
      }
    },
  }
}
