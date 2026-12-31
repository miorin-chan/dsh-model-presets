import type {} from '@deepseek-ai/cordis'
import type { ComponentType } from 'react'
import type { ModelCatalogModel } from '@deepseek-ai/dsh-api-settings-controller/types'
import type { Preset } from './presets.js'

/** Optional Client contract with dsh-acp-agents. No Session, message or process handles cross it. */
export type AcpModelChoice = { model: string; effort?: string }
export interface AcpObservedCatalog {
  models: readonly { id: string; name: string; group?: string }[]
  effortsByModel: Readonly<Record<string, readonly { id: string; name: string }[]>>
}

export interface AcpSnapshot {
  profiles: readonly { id: string; label: string }[]
  observedCatalogs?: Readonly<Record<string, AcpObservedCatalog>>
  conversations: readonly { id: string; profileId: string; updatedAt: number; lastUsed?: AcpModelChoice }[]
}

export interface AcpSource {
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => AcpSnapshot
}

export interface AcpTarget {
  profileId: string
  profileLabel: string
  catalog: AcpObservedCatalog
  current?: AcpModelChoice
  lastUsed?: AcpModelChoice
  locked: boolean
  pending: boolean
  conflict?: string
  apply: (choice: AcpModelChoice) => Promise<void>
  dismiss: () => void
  openPane: () => void
  back: () => void
  reportFailure: (message: string) => void
}

declare module '@deepseek-ai/cordis' {
  interface Context { modelPresets: ModelPresetsService }
}

export interface ModelPresetsService {
  registerAcp: (source: AcpSource) => () => void
  Menu: ComponentType<AcpTarget>
  Pane: ComponentType<AcpTarget>
}

const empty: AcpSnapshot = { profiles: [], conversations: [] }

/** Only mounted settings and editors subscribe to history. Disposing an old source cannot remove its successor. */
export function createAcpRegistry() {
  let source: AcpSource | undefined
  const listeners = new Set<() => void>()
  const notify = () => { for (const listener of listeners) listener() }
  let unsubscribe: (() => void) | undefined
  function replace(next?: AcpSource) {
    unsubscribe?.()
    source = next
    unsubscribe = listeners.size ? source?.subscribe(notify) : undefined
    notify()
  }
  return {
    registerAcp(next: AcpSource) {
      replace(next)
      return () => { if (source === next) replace() }
    },
    getSnapshot: () => source?.getSnapshot() ?? empty,
    subscribe(listener: () => void) {
      listeners.add(listener)
      if (listeners.size === 1) unsubscribe = source?.subscribe(notify)
      return () => {
        listeners.delete(listener)
        if (!listeners.size) {
          unsubscribe?.()
          unsubscribe = undefined
        }
      }
    },
  }
}

/** ACP has one fixed agent per editor and no DSH provider or directory route. */
export interface AcpGroup {
  id: undefined
  profileId: string
  name: string
  models: readonly ModelCatalogModel[]
}

export function acpGroup(profileId: string, name: string, catalog?: AcpObservedCatalog): AcpGroup {
  return {
    id: undefined, profileId, name,
    models: catalog?.models.map(({ id, name, group }) => {
      // An observed empty array rules out every explicit effort. An absent key defers validation to the agent.
      const efforts = Object.hasOwn(catalog.effortsByModel, id) ? catalog.effortsByModel[id] : undefined
      return { id, name: group ? `${group} · ${name || id}` : name, reasoning: efforts && { efforts } }
    }) ?? [],
  }
}

export function acpPreset({ model, effort }: AcpModelChoice): Preset {
  return { model, ...effort === undefined ? {} : { reasoningEffort: effort } }
}

export function acpChoice({ provider, model, reasoningEffort }: Preset): AcpModelChoice {
  if (provider !== undefined) throw new TypeError('Expected an ACP preset')
  return { model, ...reasoningEffort === undefined ? {} : { effort: reasoningEffort } }
}
