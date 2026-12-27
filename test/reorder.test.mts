import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dragIntent, dragPlacement, rowOffset } from '@miorin/dsh-client-micro-ui/pointer-list-drag'

const heights = [54, 72, 54, 90]

test('a grip near the scrolling edge ignores jitter and pauses outside the list', () => {
  const bounds = { left: 0, right: 400, top: 100, bottom: 500 }
  const intent = (clientX, clientY, lifted = false) => dragIntent(473, lifted, { clientX, clientY }, bounds)
  assert.equal(intent(32, 473), 'wait')
  assert.equal(intent(33, 477), 'wait')
  assert.equal(intent(32, 478), 'move')
  assert.equal(intent(32, 468), 'move')
  assert.equal(intent(32, 473, true), 'move')
  assert.equal(intent(32, 501, true), 'outside')
  assert.equal(intent(-1, 478, true), 'outside')
})

test('a wrapped neighbor gives way only after half its own height', () => {
  assert.equal(dragPlacement(heights, 0, 35).to, 0)
  assert.equal(dragPlacement(heights, 0, 36).to, 1)
  assert.equal(dragPlacement(heights, 2, -35).to, 2)
  assert.equal(dragPlacement(heights, 2, -36).to, 1)
})

test('moving across multiple rows displaces only crossed rows by the source height', () => {
  const down = dragPlacement(heights, 1, 103)
  assert.equal(down.to, 3)
  assert.equal(down.snap, 144)
  assert.deepEqual(heights.map((_, i) => rowOffset(down, i)), [0, 103, -72, -72])
  const up = dragPlacement(heights, 3, -100)
  assert.equal(up.to, 1)
  assert.equal(up.snap, -126)
  assert.deepEqual(heights.map((_, i) => rowOffset(up, i)), [0, 90, 90, -100])
})

test('the lifted row stays inside the list and reversals leave no residual gap', () => {
  assert.equal(dragPlacement(heights, 1, -999).offset, -54)
  assert.equal(dragPlacement(heights, 1, 999).offset, 144)
  const back = dragPlacement(heights, 1, 0)
  assert.equal(back.to, 1)
  assert.deepEqual(heights.map((_, i) => rowOffset(back, i)), [0, 0, 0, 0])
})
