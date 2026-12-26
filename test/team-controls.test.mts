import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import {
  createObservableSource,
  createTestConfigForm,
  createTestContext,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { teamAction, teamControls } from '../src/client/team-controls.ts'

const require = createRequire(import.meta.url)
const react = require('react') as typeof import('react')
const serverReact = {
  ...react,
  useSyncExternalStore: <T,>(
    subscribe: (onStoreChange: () => void) => () => void,
    getSnapshot: () => T,
  ) => react.useSyncExternalStore(subscribe, getSnapshot, getSnapshot),
}

test('the team shortcut accepts drafts and rewinds but excludes side sessions and live or listed subagents', () => {
  const loaded = loadClientBundle(new URL('../client.js', import.meta.url), {
    expectedId: '@miorin/dsh-model-presets',
    react: serverReact,
    primitiveOverrides: { IconAgentsOutlineRegular: () => null },
  })
  const ctx = createTestContext({
    services: {
      modelDirectories: { directoryFor: () => ({}) },
      remote: {
        models: { catalog: async () => ({ ok: true, value: { groups: [] } }) },
        agentTeams: { setEnabled: async () => ({ ok: true }) },
      },
    },
  })
  // @miorin/dsh-plugin-test-kit@0.1.1 spreads iterable slot disposers only on unmount; drain generator callbacks eagerly.
  const baseSlots = ctx.slots
  const slots = Object.create(baseSlots) as typeof baseSlots
  slots.inject = (name, callback) => baseSlots.inject(name, () => {
    const result = callback()
    return result !== undefined && typeof result !== 'function' ? [...result] : result
  })
  ctx.setService('slots', slots)
  loaded.plugin.apply(ctx)
  const CompactPane = ctx.slots.require('conversation.input.model.pane').component
  ctx.disposeSync()
  ctx.assertClean()

  const presetForm = createTestConfigForm({
    usePresetSlider: true,
    presets: [
      { provider: 'a', model: 'first' },
      { provider: 'b', model: 'second' },
    ],
  })
  const directory = {
    store: createObservableSource({ groups: [], current: null, pending: null, routable: true }),
    select: async () => ({ ok: true }),
  }

  function render(row: unknown, subagent: unknown = null) {
    return renderToStaticMarkup(createElement(CompactPane, {
      sessionId: 'current',
      presetForm,
      directory,
      locked: false,
      dismiss: () => {},
      open: () => {},
      reportFailure: () => {},
      t: (key: string) => key,
      team: { t: (key: string) => `team.${key}` },
      useSession: (select: (state: unknown) => unknown) => select({ subagent }),
      useSessions: (select: (state: unknown) => unknown) => select({ byId: { current: row } }),
      useProjection: (key: string) => key === 'agentTeam' ? { enabled: true } : { lastUsed: null },
    }))
  }
  for (const row of [undefined, {}, { blank: true }, { origin: 'rewind' }]) {
    assert.match(render(row), /aria-label="team\.command\.title"/)
    assert.doesNotMatch(render(row, {}), /aria-label="team\.command\.title"/)
  }
  for (const origin of ['subagent', 'side']) {
    assert.doesNotMatch(render({ origin }), /aria-label="team\.command\.title"/, origin)
  }
})

test('teamwork changes wait for request history and only require confirmation when disabling after use', () => {
  for (const enabled of [false, true]) {
    assert.equal(teamAction(enabled, undefined, false), 'disabled')
    for (const used of [false, true]) assert.equal(teamAction(enabled, used, true), 'disabled')
  }
  assert.equal(teamAction(false, false, false), 'enable')
  assert.equal(teamAction(false, true, false), 'enable')
  assert.equal(teamAction(true, false, false), 'disable')
  assert.equal(teamAction(true, true, false), 'confirm')
})

test('teamwork failures use the host message and allow retry', async () => {
  let attempt = 0
  const team = teamControls((key, params) => `${key}: ${params.message}`, async () => {
    attempt++
    if (attempt === 1) return { ok: false, error: { message: 'locked' } }
    if (attempt === 2) throw new Error('offline')
    return { ok: true }
  })
  assert.equal(await team.save(false), 'mode.failed: locked')
  assert.equal(await team.save(false), 'mode.failed: offline')
  assert.equal(await team.save(false), null)
  assert.equal(attempt, 3)
})
