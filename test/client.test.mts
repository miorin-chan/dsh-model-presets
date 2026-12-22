import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { Config, apply } from '../index.js'

const require = createRequire(import.meta.url)
const id = 'dsh-model-presets'
let registration
globalThis.window = { __ModuleLoader__: { load(entry) { registration = entry } } }
await import('../client.js')
delete globalThis.window
assert.equal(registration.id, '@miorin/dsh-model-presets')
const plugin = registration.factory(name => {
  if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
  assert.ok(['react', 'react/jsx-runtime', 'react-dom'].includes(name), `unsupported browser dependency ${name}`)
  return require(name)
})

function client() {
  const disposers = new Set()
  const slots = new Map()
  const locales = new Map()
  const directory = { session: 'test' }
  const presetForm = {}
  const requests = []
  const ctx = {
    effect(install) { const dispose = install(); disposers.add(dispose); return dispose },
    locale: {
      register(key, labels) { locales.set(key, labels); return () => locales.delete(key) },
      bind(namespace) { assert.equal(namespace, 'agent-team'); return key => key },
    },
    slots: {
      inject(name, install) {
        const result = install()
        const undo = typeof result === 'function' ? [result] : [...result]
        const dispose = () => { for (const release of undo.splice(0).reverse()) release() }
        disposers.add(dispose)
        return dispose
      },
      register(meta, render) {
        assert.equal(typeof render, 'function')
        assert.equal(meta.locale, id)
        slots.set(meta.name, meta)
        return () => slots.delete(meta.name)
      },
    },
    configForms: { get(key) { assert.equal(key, id); return presetForm } },
    modelDirectories: { directoryFor(session) { assert.equal(session, 'test'); return directory } },
    remote: {
      models: { async catalog() { requests.push('catalog'); return { ok: true, value: { groups: [] } } } },
      agentTeams: { async setEnabled(session, enabled) { requests.push({ session, enabled }); return { ok: true } } },
    },
  }
  plugin.apply(ctx)
  return { slots, locales, requests, directory, presetForm, dispose() { for (const dispose of disposers) dispose() } }
}

test('only registers additive slots, opens the same editor, and tears everything down', async () => {
  const env = client()
  assert.deepEqual([...env.slots.keys()], ['shell.overlay', 'conversation.input.model.pane', 'conversation.input.model.options', 'plugins.bundle.config'])
  const pane = env.slots.get('conversation.input.model.pane')
  assert.equal(pane.key, id)
  assert.equal(pane.inject('test').directory, env.directory)
  assert.ok(plugin.inject.includes('modelDirectories') && plugin.inject.includes('configForms'))
  const menu = env.slots.get('conversation.input.model.options')
  assert.equal(menu.id, id)
  assert.ok(menu.order > 0)
  const injected = menu.inject('test')
  assert.equal(injected.directory, env.directory)
  const settings = env.slots.get('plugins.bundle.config')
  assert.equal(settings.key, registration.id)
  assert.equal(settings.inject().presetForm, injected.presetForm)
  assert.deepEqual(env.requests, [], 'neither registration nor opening the menu fetches history or a catalog')
  assert.deepEqual(await settings.inject().loadGroups(), [])
  assert.deepEqual(env.requests, ['catalog'])
  const { dialog } = env.slots.get('shell.overlay').inject()
  let updates = 0
  const unsubscribe = dialog.subscribe(() => updates++)
  injected.open({ start: 'add', groups: [] })
  assert.equal(dialog.getSnapshot().start, 'add')
  env.dispose()
  assert.equal(dialog.getSnapshot(), null)
  assert.equal(updates, 2)
  unsubscribe()
  assert.equal(env.slots.size + env.locales.size, 0)
})

test('the team shortcut targets only the originating session and cancelling never writes', async () => {
  const env = client()
  assert.ok(plugin.inject.includes('remote.agentTeams'))
  const { team, open } = env.slots.get('conversation.input.model.pane').inject('test')
  const { dialog } = env.slots.get('shell.overlay').inject()
  assert.equal(await team.save(true), null)
  open({ start: 'disableTeam', team })
  dialog.close()
  assert.deepEqual(env.requests, [{ session: 'test', enabled: true }])
  open({ start: 'disableTeam', team })
  assert.equal(await dialog.getSnapshot().team.save(false), null)
  assert.deepEqual(env.requests, [{ session: 'test', enabled: true }, { session: 'test', enabled: false }])
  env.dispose()
  assert.equal(dialog.getSnapshot(), null)
})

test('all eight localized dictionaries, placeholders and plugin detail documents agree', async () => {
  const env = client()
  const labels = env.locales.get(id)
  const keys = Object.keys(labels.en).sort()
  const tokens = text => text.match(/\{\w+\}/g)?.sort() ?? []
  assert.deepEqual(Object.keys(labels).sort(), ['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh'])
  for (const [language, dictionary] of Object.entries(labels)) {
    assert.deepEqual(Object.keys(dictionary).sort(), keys)
    for (const key of keys) {
      assert.ok(dictionary[key].trim())
      assert.deepEqual(tokens(dictionary[key]), tokens(labels.en[key]))
    }
    const { meta } = JSON.parse(await readFile(new URL(`../locale/${language}.json`, import.meta.url), 'utf8'))
    assert.ok(meta.title && meta.description)
    const detail = language === 'en' ? 'docs/DETAIL.md' : language === 'zh' ? 'docs/DETAIL.zh.md' : undefined
    assert.equal(meta.detail, detail, language)
    if (detail !== undefined) assert.ok((await readFile(new URL(`../${detail}`, import.meta.url), 'utf8')).trim())
  }
  env.dispose()
})

test('volatile configuration round-trips ordered routes and rejects invalid fields', () => {
  const read = presets => Config({ presets }).presets.get()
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
  let cleanup
  const fiber = {}
  apply({ fiber, inject(names, use) {
    assert.deepEqual(names, ['settings'])
    use({ effect(fn) { cleanup = fn() }, settings: { configure(options, owner) {
      assert.equal(owner, fiber)
      assert.deepEqual(options, { auto: false })
      return () => { disposed = true }
    } } })
  } })
  cleanup()
  assert.equal(disposed, true)
})
