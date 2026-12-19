import assert from 'node:assert/strict'
import { test } from 'node:test'
import { teamAction, teamControls } from '../src/client/team-controls.ts'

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
