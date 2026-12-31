import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { build } from 'esbuild'

// Resolve the production .js imports to TS without exposing test hooks in the DSH factory.
const compiled = await build({
  stdin: {
    contents: `export * from './presets.js'; export * from './recent.js'; export * from './acp.js'`,
    resolveDir: fileURLToPath(new URL('../src/client/', import.meta.url)),
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
})
const { sameChoice, describe, compactCaption, offeredEfforts, choosePreset, savePresets, saveSlider, sliderAvailable,
  acpGroup, acpPreset, presetsFor, createAcpRegistry,
  initialDraft, recentChoices, availableSuggestions, previewSuggestions, sameSuggestions, RECENT_LIMIT } =
  await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].contents).toString('base64')}`)

const auto = { provider: 'a', model: 'nova' }
const high = { ...auto, reasoningEffort: 'high' }
const other = { ...high, provider: 'b' }
const mini = { ...auto, model: 'mini' }
const t = (k, args) => args ? `${k} ${args.message}` : k
const reasoning = { defaultEffort: 'high', efforts: [{ id: 'high', name: 'High' }, { id: 'off', name: 'Off' }] }
const models = [{ id: 'nova', name: 'Nova', reasoning }, { id: 'mini', name: 'Mini' }]
const groups = [{ id: 'a', name: 'Local A', models }, { id: 'b', name: 'Local B', models }]

test('default and explicit effort stay distinct, even when effective efforts match', () => {
  assert.equal(sameChoice(auto, high), false)
  assert.equal(sameChoice(high, other), false)
  assert.equal(sameChoice(high, { ...high, name: 'Work' }), true)
  assert.equal(describe(groups, auto, t).detail, 'followDefault · Local A')
  assert.equal(describe(groups, high, t).detail, 'High · Local A')
  assert.equal(describe(groups, mini, t).detail, 'Local A')
  assert.deepEqual(describe(groups, { ...high, name: 'Work' }, t), describe(groups, high, t))
  assert.deepEqual(compactCaption(groups, { ...high, name: 'Work' }, t), { model: 'Nova', level: 'High' })
  assert.equal(compactCaption(groups, auto, t).level, 'High · followDefault')
  assert.equal(compactCaption(groups, mini, t).level, 'noEffort')
})

test('a new draft avoids an immediate duplicate when another default or effort is available', () => {
  const local = groups.slice(0, 1)
  assert.equal(initialDraft([], []), undefined)
  assert.deepEqual(initialDraft(local, []), auto)
  assert.deepEqual(initialDraft(local, [auto]), mini)
  assert.deepEqual(initialDraft(local, [auto, mini]), high)
  assert.deepEqual(initialDraft(local, [auto, mini, high, { ...auto, reasoningEffort: 'off' }]), auto)
})

test('ambiguous models and providers carry ids, with effort first for a narrow menu', () => {
  const name = 'Model'.repeat(18)
  const entries = models.map(m => ({ ...m, name, reasoning }))
  const duplicates = groups.map(g => ({ ...g, name: 'Local', models: entries }))
  assert.equal(describe(duplicates, high, t).title, `nova · ${name}`)
  assert.equal(describe(duplicates, mini, t).title, `mini · ${name}`)
  assert.equal(describe(duplicates, { ...other, name: 'Work' }, t).detail, 'High · b · Local')
  assert.equal(compactCaption(duplicates, other, t).model, name)
})

test('only hide off for native built-in routes when it is not their default', () => {
  assert.deepEqual(offeredEfforts(groups, high), reasoning.efforts)
  for (const id of ['deepseek-account', 'deepseek-official']) {
    const p = { ...auto, provider: id, reasoningEffort: 'off' }
    const native = [{ id, models }]
    assert.deepEqual(offeredEfforts(native, p), [reasoning.efforts[0]])
    assert.equal(describe(native, p, t).unavailable, 'missingEffort')
    const fallback = [{ id, models: [{ id: 'nova', reasoning: { ...reasoning, defaultEffort: 'off' } }] }]
    assert.deepEqual(offeredEfforts(fallback, p), reasoning.efforts)
  }
})

function directory() {
  const state = { groups, current: auto, routable: auto, pending: null }
  const events = []
  const controls = { locked: false, dismiss: () => events.push('dismiss'), reportFailure: message => events.push(message) }
  const directory = {
    store: { getSnapshot: () => state },
    async select(value) { events.push(value); return { ok: true } },
  }
  return { state, controls, events, directory, select: p => choosePreset(directory, p, controls, t) }
}

test('switch through the session directory once and leave out labels and extra data', async () => {
  const d = directory()
  await d.select({ ...high, name: 'Work', field: 99 })
  assert.deepEqual(d.events, ['dismiss', high])
  d.state.current = high
  await d.select(high)
  assert.deepEqual(d.events, ['dismiss', high, 'dismiss'])
  await d.select(auto)
  assert.deepEqual(d.events.at(-1), auto)
})

test('pending, locked, unroutable and missing entries neither dismiss nor change selection', async () => {
  const d = directory()
  for (const [candidate, reason] of [
    [{ ...auto, provider: 'gone' }, 'missingProvider'], [{ ...auto, model: 'gone' }, 'missingModel'],
    [{ ...mini, reasoningEffort: 'high' }, 'missingEffort'],
  ]) {
    assert.equal(describe(groups, candidate, t).unavailable, reason)
    await d.select(candidate)
  }
  d.controls.locked = true
  await d.select(high)
  d.controls.locked = false
  d.state.pending = other
  await d.select(high)
  d.state.pending = null
  d.state.routable = null
  await d.select(high)
  assert.deepEqual(d.events, [])
  assert.equal(d.state.current, auto)
})

test('remote failures and thrown errors report once without an optimistic selection', async () => {
  const d = directory()
  d.directory.select = async () => ({ ok: false, error: { message: 'offline' } })
  await d.select(high)
  d.directory.select = async () => { throw new Error('expired') }
  await d.select(other)
  assert.deepEqual(d.events, ['dismiss', 'switchFailed offline', 'dismiss', 'switchFailed expired'])
  assert.equal(d.state.current, auto)
})

function form() {
  const state = { revision: 7, status: 'ready', writable: true }
  const calls = []
  const form = { getSnapshot: () => state, async mutate(...args) { calls.push(args); return true } }
  return { form, state, calls, save: rows => savePresets(form, rows, 7) }
}

test('save one ordered revision-checked update and preserve default omission', async () => {
  const f = form()
  assert.equal(await f.save([{ ...other, name: ' Local ', extra: 'omit' }, { ...auto, name: ' ' }, high]), 'ok')
  assert.deepEqual(f.calls, [[[{ op: 'set', path: ['presets'], value: [other, auto, high] }], 7]])
})

test('only opt in for two or more distinct routes without duplicates', () => {
  for (const rows of [[], [auto], [auto, { ...auto, name: 'legacy' }], [auto, high, auto]]) {
    assert.equal(sliderAvailable(true, rows), false)
  }
  assert.equal(sliderAvailable(false, [auto, high]), false)
  assert.equal(sliderAvailable(true, [auto, high, other]), true)
})

test('legacy duplicate pairs can be repaired individually but cannot be introduced elsewhere', async () => {
  const f = form()
  f.state.value = { presets: [auto, auto, high, high] }
  assert.equal(await f.save([auto, high, other, other]), 'duplicate')
  assert.equal(await f.save([auto, high, high]), 'ok')
  assert.equal(f.calls.length, 1)
})

test('slider toggle never rewrites legacy rows, even on conflict or read-only forms', async () => {
  const f = form()
  assert.equal(await saveSlider(f.form, true, 7), 'ok')
  f.state.revision++
  assert.equal(await saveSlider(f.form, false, 7), 'conflict')
  f.state.writable = false
  assert.equal(await saveSlider(f.form, false, 8), 'readOnly')
  assert.deepEqual(f.calls, [[[{ op: 'set', path: ['usePresetSlider'], value: true }], 7]])
})

test('no writes on duplicate, stale, read-only or unloaded state, including delete-all', async () => {
  const f = form()
  assert.equal(await f.save([auto, { ...auto, name: 'Two' }]), 'duplicate')
  f.state.revision++
  assert.equal(await f.save([]), 'conflict')
  f.state.revision--
  f.state.writable = false
  assert.equal(await f.save([auto]), 'readOnly')
  f.state.writable = true
  f.state.status = 'loading'
  assert.equal(await f.save([]), 'readOnly')
  assert.deepEqual(f.calls, [])
})

test('a race during submission reports conflict, other save failures allow retry', async () => {
  const f = form()
  f.form.mutate = async () => false
  assert.equal(await f.save([]), 'saveFailed')
  f.form.mutate = async () => { throw new Error('offline') }
  assert.equal(await f.save([]), 'saveFailed')
  f.form.mutate = async () => { f.state.revision++; return false }
  assert.equal(await f.save([]), 'conflict')
})

function history(rows) {
  return { ids: rows.map((_, i) => String(i)), byId: Object.fromEntries(rows.entries()) }
}
const used = lastUsed => ({ projectionValues: { modelSelection: { lastUsed, next: other } } })

test('recent summaries count last requests only, use host order for ties and omit unrelated fields', () => {
  const list = history([undefined, {}, { blank: true, ...used(other) }, { origin: 'side', ...used(other) },
    { origin: 'subagent', ...used(other) }, used(undefined), used({}), used(auto), used(high),
    { ...used(other), get body() { throw new Error('message access') } }, used({ ...high, extra: 'omit' })])
  assert.deepEqual(recentChoices(list), [
    { preset: high, count: 2 }, { preset: auto, count: 1 }, { preset: other, count: 1 },
  ])
  assert.deepEqual(recentChoices(history([])), [])
})

test('excluded rows neither read summaries nor displace a rewind at the end of the window', () => {
  const excluded = [{ blank: true }, { origin: 'side' }, { origin: 'subagent' }].map(row => ({
    ...row, get projectionValues() { throw new Error('excluded summary') },
  }))
  const rows = [undefined, ...excluded, ...Array.from({ length: 49 }, () => used(high)),
    { origin: 'rewind', ...used(auto) }, used(other)]
  assert.deepEqual(recentChoices(history(rows)), [{ preset: high, count: 49 }, { preset: auto, count: 1 }])
})

test('recommendations skip saved combinations, preserving different providers and efforts in usage order', () => {
  const recent = recentChoices(history([auto, high, high, mini, other, other, other].map(used)))
  const saved = [{ ...other, name: 'legacy' }, mini]
  const rows = availableSuggestions(recent, saved, groups, t)
  assert.deepEqual(rows.map(row => row.preset), [high, auto])
  assert.deepEqual(rows.map(row => row.count), [2, 1])
  assert.deepEqual(availableSuggestions(recent, [...saved, high, auto], groups, t), [])
  assert.deepEqual(availableSuggestions(recent, [high, auto], groups, t).map(row => row.preset), [other, mini])
  assert.equal(saved.length, 2)
})

test('unavailable combinations leave no gaps ahead of usable recommendations', () => {
  const list = history([{ ...auto, provider: 'gone' }, { ...auto, model: 'gone' },
    { ...auto, reasoningEffort: 'gone' }, high].map(used))
  const recent = recentChoices(list)
  assert.deepEqual(availableSuggestions(recent, [], groups, t).map(row => row.preset), [high])
  assert.deepEqual(availableSuggestions(recent, [], [], t), [])
  assert.deepEqual(availableSuggestions([], [], groups, t), [])
})

test('a selection beyond the first three stays visible without changing the expanded list', () => {
  const recent = recentChoices(history([high, auto, other, mini].map(used)))
  const rows = availableSuggestions(recent, [], groups, t)
  const preview = selected => previewSuggestions(rows, selected).map(row => row.preset)
  assert.deepEqual(preview(mini), [high, auto, mini])
  assert.deepEqual(preview(auto), [high, auto, other])
  assert.deepEqual(preview({ ...mini, provider: 'b' }), [high, auto, other])
  assert.deepEqual(rows.map(row => row.preset), [high, auto, other, mini])
})

test('the session selector reacts to a new combination, order or count, ignoring unrelated changes', () => {
  const rows = recentChoices(history([used(high), used(other)]))
  assert.ok(sameSuggestions(rows, structuredClone(rows)))
  assert.ok(!sameSuggestions(rows, rows.toReversed()))
  assert.ok(!sameSuggestions(rows, rows.slice(1)))
  assert.ok(!sameSuggestions(rows, recentChoices(history([used(high), used(high), used(other)]))))
})

test('stop after 50 ordinary sessions even if a summary is cold', () => {
  assert.equal(RECENT_LIMIT, 50)
  const rows = [{ blank: true }, {}, ...Array.from({ length: 49 }, () => used(high)),
    { get projectionValues() { throw new Error('beyond window') } }]
  assert.deepEqual(recentChoices(history(rows)), [{ preset: high, count: 49 }])
})

test('ACP availability distinguishes observed, absent and unknown efforts without leaking native rules', () => {
  const acp = [acpGroup('deepseek-account', 'My agent', {
    models: [
      { id: 'a', name: 'First', group: 'Cloud' }, { id: 'b', name: 'Second' },
      { id: 'c', name: 'Third' }, { id: 'constructor', name: 'Fourth' },
    ],
    effortsByModel: { a: [{ id: '', name: 'Automatic' }, { id: 'off', name: 'Off' }], b: [] },
  })]
  const show = (model, effort) => describe(acp, acpPreset({ model, effort }), t)
  assert.equal(show('a', '').title, 'Cloud · First')
  assert.equal(show('a', '').detail, 'Automatic · My agent')
  assert.equal(show('a').detail, 'modelOnly · My agent')
  assert.equal(show('a', 'off').unavailable, undefined)
  assert.equal(show('a', 'high').unavailable, 'missingEffort')
  assert.equal(show('b', '').unavailable, 'missingEffort')
  assert.equal(show('b').unavailable, undefined)
  assert.equal(show('c', 'high').unavailable, undefined)
  assert.equal(show('constructor', '').unavailable, undefined)
  assert.equal(show('d').unavailable, 'missingModel')
  assert.ok(sliderAvailable(true, [acpPreset({ model: 'a', effort: '' }), acpPreset({ model: 'a' })]))
})

test('ACP changes use the same revision lock, only replace the intended bucket, and permit deleting its last row', async () => {
  const f = form()
  const a = { model: 'a', effort: '' }
  const b = { model: 'a' }
  f.state.value = { presets: [high], acpPresets: { one: [a], two: [b] } }
  assert.deepEqual(presetsFor(f.state.value, 'one'), [acpPreset(a)])
  assert.deepEqual(presetsFor(f.state.value, 'constructor'), [])
  assert.deepEqual(presetsFor(f.state.value), [high])
  const save = (next, revision = 7) => savePresets(f.form, next.map(acpPreset), revision, 'one')
  assert.equal(await save([b, a]), 'ok')
  assert.equal(await save([]), 'ok')
  assert.equal(await save([a, a]), 'duplicate')
  assert.equal(await save([a], 6), 'conflict')
  f.state.writable = false
  assert.equal(await save([b]), 'readOnly')
  assert.deepEqual(f.calls, [
    [[{ op: 'set', path: ['acpPresets'], value: { one: [b, a], two: [b] } }], 7],
    [[{ op: 'set', path: ['acpPresets'], value: { two: [b] } }], 7],
  ])
  assert.deepEqual(f.state.value, { presets: [high], acpPresets: { one: [a], two: [b] } })
})

test('ACP recommendations count one last use per listed main conversation in the selected profile window', () => {
  const a = { model: 'a', effort: '' }
  const b = { model: 'a' }
  const c = { model: 'c' }
  const rows = Array.from({ length: 57 }, (_, i) => ({ id: String(i), profileId: 'one', updatedAt: i, lastUsed: i < 2 ? c : a }))
  rows[56].profileId = 'two'
  rows[51].lastUsed = b
  rows[50].lastUsed = undefined
  rows[49].lastUsed = c
  const list = history(rows.map(() => ({ get projectionValues() { throw new Error('native projection read') } })))
  list.ids.splice(55, 1)
  list.byId[54] = { origin: 'subagent' }
  list.byId[53] = { origin: 'side' }
  list.byId[52] = { blank: true }
  const recent = recentChoices(list, { profileId: 'one', snapshot: { conversations: rows } })
  assert.deepEqual(recent, [
    { preset: acpPreset(a), count: 47 }, { preset: acpPreset(b), count: 1 }, { preset: acpPreset(c), count: 1 },
  ])
})

test('late and replaced ACP sources update mounted settings and release conditional subscriptions', () => {
  const registry = createAcpRegistry()
  const listeners = new Set<() => void>()
  const source = (name: string) => ({ getSnapshot: () => name, subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  } })
  const seen = []
  const stop = registry.subscribe(() => seen.push(registry.getSnapshot()))
  const release = registry.registerAcp(source('first'))
  const remove = registry.registerAcp(source('second'))
  release()
  assert.equal(listeners.size, 1)
  for (const listener of listeners) listener()
  remove()
  assert.equal(listeners.size, 0)
  assert.deepEqual(seen, ['first', 'second', 'second', { profiles: [], conversations: [] }])
  stop()
  const dispose = registry.registerAcp(source('unused'))
  assert.equal(listeners.size, 0)
  dispose()
})
