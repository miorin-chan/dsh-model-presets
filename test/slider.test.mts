import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

// Keep the component and the server renderer on the same React instance.
const compiled = await build({
  entryPoints: [fileURLToPath(new URL('../src/client/slider.tsx', import.meta.url))],
  bundle: true, write: false, format: 'esm', jsx: 'automatic',
  plugins: [{ name: 'react', setup(builder) {
    builder.onResolve({ filter: /^react(\/jsx-runtime)?$/ }, ({ path }) => ({ path: import.meta.resolve(path), external: true }))
  } }],
})
const { PresetSlider } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].contents).toString('base64')}`)

function render(selected: number, disabled = false) {
  return renderToStaticMarkup(createElement(PresetSlider, {
    items: ['low', 'medium', 'missing', 'high', 'max'].map(label => ({ label, disabled: label === 'missing' })),
    label: 'effort', unmatched: 'other', selected, disabled,
  }))
}

test('dragging across stops and reversing only moves one edge, without recoloring stationary dots', () => {
  const tracks = [0, 1, 4, 3, 0].map(index => {
    const track = render(index).split('</style>')[1]
    assert.equal(track.match(/data-unavailable="true"/g)?.length, 2, 'the hollow stop survives on both backgrounds')
    return track.replace(`width:calc(${index * 25}% + 15px)`, 'width:target')
  })
  assert.equal(new Set(tracks).size, 1)
  assert.match(tracks[0], /dsmp-fill" style="width:target".*dsmp-covered.*dsmp-thumb/)
  assert.doesNotMatch(render(-1).split('</style>')[1], /dsmp-thumb|dsmp-fill/)
})

test('saving locks the target without dimming or replacing the track', () => {
  const pending = render(3, true)
  assert.match(pending, /aria-disabled="true"/)
  assert.match(pending, /aria-valuenow="4"/)
  assert.equal(pending.split('</style>')[1], render(3).split('</style>')[1])
  const dimmingRules = pending.match(/[^{}]*\.dsmp-slider[^{}]*\{[^}]*opacity:[^}]*\}/g)
  assert.equal(dimmingRules?.length, 1)
  assert.match(dimmingRules[0], /\.dsmp-compact\[aria-busy=false\]/)
})

test('a conflict allows confirming the actual stop again, but pending and unavailable stops stay locked', () => {
  const events: number[] = []
  function confirm(allowReselect: boolean, disabled: boolean, unavailable: boolean) {
    let tree
    renderToStaticMarkup(createElement(() => {
      tree = PresetSlider({
        items: [{ label: 'low', disabled: unavailable }, { label: 'high', disabled: false }],
        selected: 0, disabled, allowReselect, onCommit: (i: number) => events.push(i),
      })
      return tree
    }))
    tree.props.onKeyDown({ key: 'Enter', nativeEvent: {}, preventDefault() {}, stopPropagation() {} })
  }
  confirm(false, false, false)
  confirm(true, true, false)
  confirm(true, false, true)
  assert.deepEqual(events, [])
  confirm(true, false, false)
  assert.deepEqual(events, [0])
})
