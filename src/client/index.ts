/** All UI is additive. The native selector still owns navigation and selection. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-agent-team/remote'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import { LABELS, type LabelKey } from './labels.js'
import { NS, PACKAGE_NAME, type PresetConfig } from './presets.js'
import { createElement } from 'react'
import { acpPreset, createAcpRegistry, type ModelPresetsService } from './acp.js'
import { PresetMenu, useMenu } from './menu.js'
import { CompactPane, PresetPane } from './compact.js'
import { useAcpTarget } from './target.js'
import { teamControls } from './team-controls.js'
import { createDialog, PresetOverlay } from './overlay.js'
import { PresetSettings } from './settings.js'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    'dsh-model-presets': LabelKey
  }
}

export const inject = ['slots', 'locale', 'configForms', 'modelDirectories', 'sessions', 'remote', 'remote:models', 'remote:agentTeams'] satisfies
  (keyof Context | 'remote:models' | 'remote:agentTeams')[]
type PluginContext = Pick<Context, Extract<(typeof inject)[number], keyof Context> | 'effect' | 'provide'>

export function apply(ctx: PluginContext): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: labels`)
  const presetForm = ctx.configForms.get<PresetConfig>(NS)
  const acp = createAcpRegistry()
  const dialog = createDialog()
  const actions = { presetForm, open: dialog.open, t: ctx.locale.bind(NS) }
  ctx.provide('modelPresets', {
    registerAcp: acp.registerAcp,
    Menu(target) {
      const controls = useAcpTarget(target, actions)
      const lastUsed = target.lastUsed && acpPreset(target.lastUsed)
      return useMenu({ ...controls, lastUsed, openPane: target.openPane })
    },
    Pane(target) {
      return createElement(PresetPane, { ...useAcpTarget(target, actions), key: target.profileId })
    },
  } satisfies ModelPresetsService)

  // Dismissing the model menu unmounts its rows. The shell owns the editor lifetime.
  ctx.slots.inject('shell.overlay', function* () {
    yield dialog.close
    yield ctx.slots.register({
      name: 'shell.overlay', id: NS, locale: NS,
      inject: () => ({ presetForm, dialog, acp }),
    }, PresetOverlay)
    yield ctx.slots.inject('conversation.input.model.pane', () => ctx.slots.register({
      name: 'conversation.input.model.pane', key: NS, locale: NS,
      inject: sessionId => ({
        presetForm, open: dialog.open, directory: ctx.modelDirectories.directoryFor(sessionId),
        team: teamControls(ctx.locale.bind('agent-team'), enabled => ctx.remote.agentTeams.setEnabled(sessionId, enabled)),
      }),
    }, CompactPane))
    yield ctx.slots.inject('conversation.input.model.options', () => ctx.slots.register({
      name: 'conversation.input.model.options', id: NS, order: 100, locale: NS,
      inject: sessionId => ({ presetForm, open: dialog.open, directory: ctx.modelDirectories.directoryFor(sessionId) }),
    }, PresetMenu))
    const loadGroups = async () => {
      const result = await ctx.remote.models.catalog()
      if (!result.ok) throw new Error(result.error.message)
      return result.value.groups
    }
    yield ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
      name: 'plugins.bundle.config', key: PACKAGE_NAME, locale: NS,
      inject: () => ({ presetForm, open: dialog.open, loadGroups, acp }),
    }, PresetSettings))
  })
}
