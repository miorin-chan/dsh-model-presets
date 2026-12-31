import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import {
  DSH_LOCALES,
  assertEightLocaleParity,
  createTestConfigForm,
  createTestContext,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import { Config, apply } from '../index.js'

const id = 'dsh-model-presets'
const loaded = loadClientBundle(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-model-presets',
})
const plugin = loaded.plugin

function client() {
  const directory = { session: 'test' }
  const presetForm = createTestConfigForm()
  const requests: unknown[] = []
  const ctx = createTestContext({
    services: {
      modelDirectories: {
        directoryFor(session: string) {
          assert.equal(session, 'test')
          return directory
        },
      },
      remote: {
        models: {
          async catalog() {
            requests.push('catalog')
            return { ok: true, value: { groups: [] } }
          },
        },
        agentTeams: {
          async setEnabled(session: string, enabled: boolean) {
            requests.push({ session, enabled })
            return { ok: true }
          },
        },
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
  ctx.configForms.register(id, presetForm)
  plugin.apply(ctx)
  return {
    ctx,
    requests,
    directory,
    presetForm,
    dispose() {
      ctx.disposeSync()
      ctx.assertClean()
    },
  }
}

test('only registers additive slots, opens the same editor, and tears everything down', async () => {
  const env = client()
  const slotNames = [
    'shell.overlay',
    'conversation.input.model.pane',
    'conversation.input.model.options',
    'plugins.bundle.config',
  ]
  for (const name of slotNames) {
    assert.equal(env.ctx.slots.entriesOfSlot(name).length, 1)
    assert.equal(env.ctx.slots.require(name).options.locale, id)
  }
  const pane = env.ctx.slots.require('conversation.input.model.pane').options
  assert.equal(pane.key, id)
  assert.equal((pane.inject as (session: string) => { directory: unknown })('test').directory, env.directory)
  assert.ok(plugin.inject!.includes('modelDirectories') && plugin.inject!.includes('configForms'))
  const menu = env.ctx.slots.require('conversation.input.model.options').options
  assert.equal(menu.id, id)
  assert.ok((menu.order ?? 0) > 0)
  const injected = (menu.inject as (session: string) => {
    directory: unknown
    presetForm: unknown
    open: (req: unknown) => void
  })('test')
  assert.equal(injected.directory, env.directory)
  const settings = env.ctx.slots.require('plugins.bundle.config').options
  assert.equal(settings.key, loaded.id)
  const settingsInjected = settings.inject!() as { presetForm: unknown; loadGroups: () => Promise<unknown[]> }
  assert.equal(settingsInjected.presetForm, injected.presetForm)
  assert.deepEqual(env.requests, [], 'neither registration nor opening the menu fetches history or a catalog')
  assert.deepEqual(await settingsInjected.loadGroups(), [])
  assert.deepEqual(env.requests, ['catalog'])
  const { dialog } = env.ctx.slots.require('shell.overlay').options.inject!() as {
    dialog: {
      subscribe: (listener: () => void) => () => void
      getSnapshot: () => { start?: string } | null
    }
  }
  let updates = 0
  const unsubscribe = dialog.subscribe(() => updates++)
  injected.open({ start: 'add', groups: [] })
  assert.equal(dialog.getSnapshot()?.start, 'add')
  env.dispose()
  assert.equal(dialog.getSnapshot(), null)
  assert.equal(updates, 2)
  unsubscribe()
})

test('the team shortcut targets only the originating session and cancelling never writes', async () => {
  const env = client()
  assert.ok(plugin.inject!.includes('remote:agentTeams'))
  const { team, open } = (env.ctx.slots.require('conversation.input.model.pane').options.inject as (session: string) => {
    team: { save: (enabled: boolean) => Promise<string | null> }
    open: (req: unknown) => void
  })('test')
  const { dialog } = env.ctx.slots.require('shell.overlay').options.inject!() as {
    dialog: {
      close: () => void
      getSnapshot: () => { team: { save: (enabled: boolean) => Promise<string | null> } } | null
    }
  }
  assert.equal(await team.save(true), null)
  open({ start: 'disableTeam', team })
  dialog.close()
  assert.deepEqual(env.requests, [{ session: 'test', enabled: true }])
  open({ start: 'disableTeam', team })
  assert.equal(await dialog.getSnapshot()!.team.save(false), null)
  assert.deepEqual(env.requests, [{ session: 'test', enabled: true }, { session: 'test', enabled: false }])
  env.dispose()
  assert.equal(dialog.getSnapshot(), null)
})

test('all eight localized dictionaries, placeholders and plugin detail documents agree', async () => {
  const env = client()
  const labels = env.ctx.locale.getNamespace(id)
  assert.ok(labels)
  assertEightLocaleParity(labels)
  for (const language of DSH_LOCALES) {
    const { meta } = JSON.parse(await readFile(new URL(`../locale/${language}.json`, import.meta.url), 'utf8'))
    assert.ok(meta.title && meta.description)
    const detail = language === 'en' ? 'docs/DETAIL.md' : language === 'zh' ? 'docs/DETAIL.zh.md' : undefined
    assert.equal(meta.detail, detail, language)
    if (detail !== undefined) assert.ok((await readFile(new URL(`../${detail}`, import.meta.url), 'utf8')).trim())
  }
  env.dispose()
})

test('volatile configuration round-trips ordered routes and rejects invalid fields', () => {
  const read = (presets: unknown) => Config({ presets }).presets.get()
  const valid = [{ provider: 'p', model: 'org/m', name: 'Quick', reasoningEffort: 'low' }, { provider: 'p', model: 'org/m' }]
  assert.deepEqual(Config({}).presets.get(), [])
  assert.deepEqual(read(structuredClone(valid)), valid)
  for (const field of ['provider', 'model', 'reasoningEffort']) {
    assert.throws(() => read([{ ...valid[0], [field]: '  ' }]), new RegExp(`${field} expect string`))
  }
  assert.throws(() => read([{ model: 'm' }]), /provider missing required/)
  assert.throws(() => read([{ ...valid[0], name: 'a'.repeat(81) }]), /name expected string length/)
  assert.throws(() => read('invalid'), /expect.*array/i)
})

test('ACP settings preserve an explicit empty option and validate nested profile rows', () => {
  const read = (acpPresets: unknown) => Config({ acpPresets }).acpPresets.get()
  const valid = { agent: [{ model: 'a/b' }, { model: 'a/b', effort: '' }], other: [{ model: 'b', effort: 'high' }] }
  assert.deepEqual(Config({}).acpPresets.get(), {})
  assert.deepEqual(read(structuredClone(valid)), valid)
  assert.throws(() => read({ agent: [{ model: ' ' }] }), /model expect string/)
  assert.throws(() => read({ agent: [{ model: 'ok', effort: false }] }), /effort expected string/)
  assert.throws(() => read({ agent: 'bad' }), /expect.*array/i)
})

test('the slider defaults on for new and legacy configs and respects an explicit opt-out', () => {
  const presets = [{ provider: 'a', model: 'first', name: 'Legacy' }, { provider: 'b', model: 'second' }]
  assert.equal(Config({}).usePresetSlider.get(), true)
  for (const flag of [undefined, false, true]) {
    const config = Config({ presets: structuredClone(presets), ...(flag === undefined ? {} : { usePresetSlider: flag }) })
    assert.equal(config.usePresetSlider.get(), flag ?? true)
    assert.deepEqual(config.presets.get(), presets)
  }
})

test('Host gives the custom form ownership and returns its cleanup', () => {
  let disposed = false
  let cleanup: (() => void) | undefined
  const fiber = {}
  apply({
    fiber,
    inject(names: string[], use: (ctx: unknown) => void) {
      assert.deepEqual(names, ['settings'])
      use({
        effect(fn: () => () => void) { cleanup = fn() },
        settings: {
          configure(options: unknown, owner: unknown) {
            assert.equal(owner, fiber)
            assert.deepEqual(options, { auto: false })
            return () => { disposed = true }
          },
        },
      })
    },
  })
  cleanup!()
  assert.equal(disposed, true)
})
