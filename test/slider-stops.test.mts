import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keyboardStop, pointerStop } from '../src/client/slider-stops.ts'

test('press chooses the nearest dot, clamping both ends to the travel of a 30px thumb', () => {
  const width = 248 - 30
  for (let i = 0; i < 5; i++) assert.equal(pointerStop(i * width / 4, width, 5), i)
  assert.equal(pointerStop(-15, width, 5), 0)
  assert.equal(pointerStop(width + 15, width, 5), 4)
  assert.equal(pointerStop(27.2, width, 5), 0)
  assert.equal(pointerStop(27.3, width, 5), 1)
  assert.equal(pointerStop(0, 0, 5), -1)
  assert.equal(pointerStop(0, width, 1), -1)
})

test('hysteresis holds a stop on reversal, including release near a midpoint', () => {
  let stop = 1
  const samples = [74, 77, 78, 76, 73, 72, 200, 0]
  const positions = samples.map(x => {
    stop = pointerStop(x, 200, 5, stop)
    return stop
  })
  assert.deepEqual(positions, [1, 1, 2, 2, 2, 1, 4, 0])
  // When there are many stops the dead band is capped at a tenth of one step.
  assert.equal(pointerStop(5.9, 200, 21, 0), 0)
  assert.equal(pointerStop(6, 200, 21, 0), 1)
})

test('keyboard steps skip unavailable items without changing their positions', () => {
  const items = [true, false, true, false, true].map(disabled => ({ disabled }))
  assert.equal(keyboardStop(items, 1, 'ArrowRight'), 3)
  assert.equal(keyboardStop(items, 3, 'ArrowLeft'), 1)
  assert.equal(keyboardStop(items, 3, 'ArrowUp'), null)
  assert.equal(keyboardStop(items, 1, 'ArrowDown'), null)
  assert.equal(keyboardStop(items, 3, 'Home'), 1)
  assert.equal(keyboardStop(items, 1, 'End'), 3)
  assert.equal(keyboardStop(items, -1, 'ArrowUp'), 1)
  assert.equal(keyboardStop(items, -1, 'ArrowDown'), 3)
  assert.equal(keyboardStop(items, 1, 'Escape'), null)
  assert.equal(keyboardStop([{ disabled: true }], -1, 'Home'), null)
})
