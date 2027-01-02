import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  createObservableSource,
  createTestConfigForm,
  createTestContext,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const react = require('react') as typeof import('react')
const serverReact = {
  ...react,
  useSyncExternalStore: <T,>(
    subscribe: (onStoreChange: () => void) => () => void,
    getSnapshot: () => T,
  ) => react.useSyncExternalStore(subscribe, getSnapshot, getSnapshot),
}
const icon = (name: string) => () => createElement('svg', { 'data-icon': name })
const loaded = loadClientBundle(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-model-presets',
  react: serverReact,
  primitiveOverrides: {
    IconCheckOutlineRegular: icon('check'),
    IconChevronRightOutlineRegular: icon('chevron'),
    IconPlusOutlineRegular: icon('plus'),
    IconRefreshOutlineRegular: icon('refresh'),
    IconSettingsOutlineRegular: icon('settings'),
  },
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
const form = createTestConfigForm({ presets: [], acpPresets: {} }, { revision: 1, status: 'ready', writable: false })
ctx.configForms.register('dsh-model-presets', form)
loaded.plugin.apply(ctx)
const PresetMenu = ctx.slots.require('conversation.input.model.options').component as (props: unknown) => unknown
const service = ctx.get('modelPresets') as { Menu: (props: unknown) => unknown; Pane: (props: unknown) => unknown }
after(() => { ctx.disposeSync(); ctx.assertClean() })

const reasoning = { defaultEffort: 'high', efforts: [{ id: 'high', name: 'High' }, { id: 'low', name: 'Low' }] }
const groups = [{ id: 'a', name: 'Local A', models: [{ id: 'nova', name: 'Nova', reasoning }, { id: 'mini', name: 'Mini' }] }]
const auto = { provider: 'a', model: 'nova' }
const high = { ...auto, reasoningEffort: 'high' }
const low = { ...auto, reasoningEffort: 'low' }
const mini = { provider: 'a', model: 'mini' }
const t = (key: string, params?: Record<string, string | number>) => params ? `${key}:${params.message}` : key

interface MenuCase {
  slider?: boolean; presets?: unknown[]; writable?: boolean; ready?: boolean
  current?: unknown; lastUsed?: unknown; projectionLoaded?: boolean
  locked?: boolean; pending?: unknown; routable?: boolean | null
  select?: (value: unknown) => Promise<unknown>
}

function renderMenu(input: MenuCase = {}) {
  const {
    slider = true, presets = [low, high], writable = true, ready = true, current = low,
    lastUsed = high, projectionLoaded = true, locked = false, pending = null, routable = true, select,
  } = input
  const events: unknown[] = []
  const store = createObservableSource({ groups, current, pending, routable })
  const presetForm = createTestConfigForm(
    { usePresetSlider: slider, presets },
    { status: ready ? 'ready' : 'loading', writable, revision: 1 },
  )
  const props = {
    t, locked,
    dismiss: () => events.push('dismiss'),
    reportFailure: (message: string) => events.push(message),
    open: (request: unknown) => events.push(request),
    openPane: (pane: unknown) => events.push(pane),
    presetForm,
    directory: {
      store,
      select: select ?? (async (value: unknown) => { events.push(value); return { ok: true } }),
    },
    useProjection: (key: string) => {
      assert.equal(key, 'modelSelection')
      return projectionLoaded ? { lastUsed, next: current } : undefined
    },
  }
  let tree: unknown
  const html = renderToStaticMarkup(createElement(() => { tree = PresetMenu(props); return tree as never }))
  return { html, body: html.split('</style>')[1] ?? html, reset: findResetButton(tree), events }
}

type ButtonElement = { props: { disabled?: boolean; onClick?: () => void } }

function findResetButton(node: unknown): ButtonElement | undefined {
  if (!node || typeof node !== 'object') return undefined
  if (Array.isArray(node)) return node.map(findResetButton).find(Boolean)
  const el = node as { type?: unknown; props?: { className?: string; children?: unknown; target?: unknown } }
  if (el.props?.className?.includes('dsmp-reset')) return el.props.children as ButtonElement
  // Component names do not survive the build; the reset entry is the only component given a `target`.
  if (typeof el.type === 'function' && el.props?.target !== undefined) return findResetButton(el.type(el.props))
  return findResetButton(el.props?.children)
}

test('slider mode places reset below preset links and hides it when blank, unloaded or already matching', () => {
  for (const state of [{ lastUsed: null }, { projectionLoaded: false }, { current: high, lastUsed: high }, { current: null, lastUsed: high }]) {
    const { body, reset } = renderMenu(state)
    assert.match(body, /dsmp-links/)
    assert.doesNotMatch(body, /dsmp-reset/)
    assert.equal(reset, undefined)
  }
  const diverged = renderMenu({ current: low, lastUsed: high })
  assert.match(diverged.body, /dsmp-top dsmp-links[\s\S]*dsmp-top dsmp-reset/)
  assert.match(diverged.body, /resetLastUsed[\s\S]*Nova · High · Local A[\s\S]*data-icon="refresh"/)
  assert.equal(diverged.reset?.props.disabled, false)

  // Explicit effort vs provider default stays distinct, matching sameChoice.
  assert.match(renderMenu({ current: high, lastUsed: auto }).body, /dsmp-reset[\s\S]*Nova · followDefault · Local A/)
})

test('list mode and read-only empty configs keep reset trailing in DOM for cyclic top rotation', () => {
  assert.match(renderMenu({ slider: false, current: mini, lastUsed: high }).body, /dsmp-list[\s\S]*dsmp-top dsmp-reset/)

  const readOnlyDiverged = renderMenu({ writable: false, presets: [], current: mini, lastUsed: high })
  assert.doesNotMatch(readOnlyDiverged.body, /dsmp-list|dsmp-links/)
  assert.match(readOnlyDiverged.body, /dsmp-top dsmp-reset/)

  assert.equal(renderMenu({ writable: false, presets: [], current: high, lastUsed: high }).html, '')
})

test('unavailable, locked, pending or unresolved states disable reset and preserve the reason', () => {
  for (const [lastUsed, reason] of [
    [{ ...high, provider: 'gone' }, 'missingProvider'],
    [{ ...high, model: 'gone' }, 'missingModel'],
    [{ ...mini, reasoningEffort: 'high' }, 'missingEffort'],
  ]) {
    const { body, reset } = renderMenu({ current: low, lastUsed })
    assert.match(body, new RegExp(`dsmp-reset[\\s\\S]*${reason}`))
    assert.equal(reset?.props.disabled, true)
  }
  for (const state of [{ locked: true }, { pending: low }, { routable: null }]) {
    assert.equal(renderMenu({ current: low, lastUsed: high, ...state }).reset?.props.disabled, true)
  }
})

test('clicking reset switches back to lastUsed once, omits extra fields, and reports failures', async () => {
  const ok = renderMenu({ current: low, lastUsed: { ...auto, extra: 'drop' } })
  ok.reset?.props.onClick?.()
  await Promise.resolve()
  assert.deepEqual(ok.events, ['dismiss', auto])

  const blocked = renderMenu({ current: low, lastUsed: { ...high, model: 'gone' } })
  blocked.reset?.props.onClick?.()
  await Promise.resolve()
  assert.deepEqual(blocked.events, [])

  const failed = renderMenu({ current: low, lastUsed: high, select: async () => ({ ok: false, error: { message: 'busy' } }) })
  failed.reset?.props.onClick?.()
  await Promise.resolve()
  assert.deepEqual(failed.events, ['dismiss', 'switchFailed:busy'])
})

const explicit = { model: 'nova', effort: '' }
const modelOnly = { model: 'nova' }
const acpCatalog = {
  models: [{ id: 'nova', name: 'Nova' }, { id: 'new', name: 'New model' }],
  effortsByModel: { nova: [{ id: '', name: 'Auto' }, { id: 'high', name: 'High' }] },
}

function acpMenu(overrides = {}, pane = false) {
  const events: unknown[] = []
  const target = {
    profileId: 'agent', profileLabel: 'Local agent', catalog: acpCatalog, locked: false, pending: false,
    current: modelOnly, lastUsed: explicit, dismiss: () => events.push('dismiss'),
    apply: async (choice: unknown) => { events.push(choice) }, reportFailure: (message: string) => events.push(message),
    ...overrides,
  }
  let tree: unknown
  const html = renderToStaticMarkup(createElement(() => {
    tree = pane ? service.Pane(target) : service.Menu(target)
    return tree as never
  }))
  return { html: html.replaceAll(/<style>.*?<[/]style>/gs, ''), reset: findResetButton(tree), events }
}

test('ACP reset preserves an explicit empty option, works read-only, and blocks duplicate or invalid submissions', async () => {
  form.replaceValue({ presets: [], acpPresets: { agent: [modelOnly, explicit], other: [{ model: 'other' }] } })
  const menu = acpMenu()
  assert.match(menu.html, /dsmp-links/)
  assert.match(menu.html, /dsmp-reset.*Nova · Auto · Local agent/s)
  menu.reset?.props.onClick?.()
  menu.reset?.props.onClick?.()
  await Promise.resolve()
  assert.deepEqual(menu.events, ['dismiss', explicit])
  for (const props of [{ pending: true }, { locked: true }, { lastUsed: { model: 'nova', effort: 'gone' } }]) {
    const blocked = acpMenu(props)
    assert.equal(blocked.reset?.props.disabled, true)
    blocked.reset?.props.onClick?.()
    assert.deepEqual(blocked.events, [])
  }
  const failure = acpMenu({ apply: async () => { throw new Error('rejected') } })
  failure.reset?.props.onClick?.()
  await Promise.resolve()
  assert.equal(failure.events[0], 'dismiss')
  assert.match(String(failure.events[1]), /rejected/)
  assert.equal(form.writes.length, 0)
})

test('ACP compact pane has no team control, shows only this profile and distinguishes unknown and unavailable levels', () => {
  form.replaceValue({ presets: [], acpPresets: {
    agent: [explicit, { model: 'new', effort: 'future' }, { model: 'nova', effort: 'removed' }],
    other: [{ model: 'other' }],
  } })
  const { html } = acpMenu({ current: explicit }, true)
  assert.match(html, /aria-valuemax="3"/)
  assert.match(html, /aria-valuenow="1"/)
  assert.ok(html.includes('<bdi>Auto</bdi>'))
  assert.equal(html.match(/data-unavailable="true"/g)?.length, 2)
  assert.doesNotMatch(html, /aria-pressed|dsmp-add|other/)
  assert.doesNotMatch(acpMenu({ current: modelOnly }, true).html, /dsmp-thumb/)
})

test('settings combine registered agents with saved offline buckets and drop unloaded sources', () => {
  const settings = ctx.slots.require('plugins.bundle.config')
  const injected = settings.options.inject!()
  const render = (override?: { presetForm: typeof form }) => renderToStaticMarkup(createElement(settings.component, {
    ...injected, ...override, view: 'page', t, useSessions: selector => selector({ ids: [], byId: {} }),
  }))
  const loading = render({ presetForm: createTestConfigForm({ presets: [] }, { status: 'loading', revision: 0, writable: false }) })
  assert.doesNotMatch(loading, /orderHint|listOrderHint/)
  form.setWritable(true)
  form.replaceValue({ presets: [], acpPresets: {} })
  assert.doesNotMatch(render(), /ACP · /)
  const empty = render()
  assert.match(empty, /sliderHint/)
  assert.match(empty, /orderHint/)
  assert.doesNotMatch(empty, /listOrderHint/)
  form.replaceValue({ presets: [low, high], acpPresets: {} })
  const readySlider = render()
  assert.match(readySlider, /orderHint/)
  assert.doesNotMatch(readySlider, /sliderHint|sliderListsHint|listOrderHint/)
  form.replaceValue({ presets: [low, high], acpPresets: {}, usePresetSlider: false })
  const listMode = render()
  assert.match(listMode, /listOrderHint/)
  assert.doesNotMatch(listMode, /orderHint|sliderHint|sliderListsHint/)
  form.replaceValue({ presets: [], acpPresets: {} })
  const source = createObservableSource({ profiles: [{ id: 'agent', label: 'Local agent' }],
    observedCatalogs: { agent: acpCatalog }, conversations: [] })
  const release = service.registerAcp(source)
  assert.match(render(), /ACP · Local agent [(]0[)]/)
  form.replaceValue({ presets: [], acpPresets: { agent: [explicit], orphan: [modelOnly] } })
  const live = render()
  assert.match(live, /sliderListsHint/)
  assert.match(live, /orderHint/)
  assert.doesNotMatch(live, /sliderHint|listOrderHint/)
  assert.match(live, /ACP · Local agent [(]1[)]/)
  assert.match(live, /ACP · orphan [(]1[)]/)
  assert.match(live, /aria-label="manage · orphan"/)
  release()
  const offline = render()
  assert.doesNotMatch(offline, /Local agent/)
  assert.match(offline, /ACP · agent [(]1[)]/)
  assert.match(offline, /loadAgent/)
  assert.equal(form.writes.length, 0)
})

test('manager list shows ordering hint only with presets and edit view omits duplicate note', async () => {
  const overlay = ctx.slots.require('shell.overlay')
  const injected = overlay.options.inject!()
  const { dialog } = injected
  const renderList = () => {
    dialog.open({ start: 'list', groups })
    const html = renderToStaticMarkup(createElement(overlay.component, {
      ...injected, t, useSessions: selector => selector({ ids: [], byId: {} }),
    }))
    dialog.close()
    return html.replaceAll(/<style>.*?<[/]style>/gs, '')
  }
  form.setWritable(true)
  form.replaceValue({ presets: [], acpPresets: {}, usePresetSlider: true })
  const emptyList = renderList()
  assert.match(emptyList, /empty/)
  assert.doesNotMatch(emptyList, /orderHint|listOrderHint/)

  form.replaceValue({ presets: [low, high], acpPresets: {}, usePresetSlider: true })
  const sliderList = renderList()
  assert.match(sliderList, /dsmp-order-hint[^>]*>orderHint<[\s\S]*dsmp-rows/)
  assert.doesNotMatch(sliderList, /listOrderHint/)

  form.replaceValue({ presets: [low, high], acpPresets: {}, usePresetSlider: false })
  const plainList = renderList()
  assert.match(plainList, /dsmp-order-hint[^>]*>listOrderHint<[\s\S]*dsmp-rows/)
  assert.doesNotMatch(plainList, /orderHint/)

  const compiled = await build({
    entryPoints: [fileURLToPath(new URL('../src/client/manager-editor.tsx', import.meta.url))],
    bundle: true, write: false, platform: 'node', format: 'esm', jsx: 'automatic',
    plugins: [
      { name: 'react', setup(builder) {
        builder.onResolve({ filter: /^react(\/jsx-runtime)?$/ }, ({ path }) => ({ path: import.meta.resolve(path), external: true }))
      } },
      { name: 'primitives', setup(builder) {
        builder.onResolve({ filter: /^@deepseek-ai\/dsh-client-ui-primitives$/ }, () => ({ path: 'primitives', namespace: 'stub' }))
        builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          loader: 'js',
          contents: `
            import { createElement } from 'react'
            export const Button = ({ children, ...rest }) => createElement('button', rest, children)
            export const IconChevronDownOutlineRegular = () => null
            export const Menu = ({ anchor }) => anchor
          `,
        }))
      } },
    ],
  })
  const { PositionPicker } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].contents).toString('base64')}`)
  const pickerHtml = renderToStaticMarkup(createElement(PositionPicker, {
    t, groups, others: [high], position: 0, locked: false, slider: true, change: () => {},
  }))
  assert.match(pickerHtml, /position/)
  assert.doesNotMatch(pickerHtml, /dsmp-order-hint|orderHint/)
})

test('ACP editor keeps missing, empty and duplicate effort IDs readable without exposing menu keys', () => {
  const overlay = ctx.slots.require('shell.overlay')
  const injected = overlay.options.inject!()
  const { dialog } = injected
  const groups = [{
    id: undefined, name: 'Local agent', profileId: 'agent',
    models: [{ id: 'nova', name: 'Nova', reasoning: { efforts: [
      { id: 'high', name: 'Power' }, { id: 'strong', name: 'Power' },
    ] } }],
  }]
  form.setWritable(true)
  form.replaceValue({ presets: [], acpPresets: {} })
  const editor = (reasoningEffort?: string) => {
    dialog.open({ start: 'add', groups, current: { model: 'nova', reasoningEffort } })
    const html = renderToStaticMarkup(createElement(overlay.component, {
      ...injected, t, useSessions: selector => selector({ ids: [], byId: {} }),
    }))
    dialog.close()
    return html
  }
  assert.match(editor(), /aria-label="effort modelOnly"/)
  assert.match(editor('retired'), /aria-label="effort retired"/)
  assert.match(editor(''), /aria-label="effort followDefault"/)
  assert.match(editor('strong'), /aria-label="effort strong · Power"/)
  assert.doesNotMatch(editor('strong'), /aria-label="provider /)
})
