import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { teamAction, teamControls } from '../src/client/team-controls.ts'

test('the team shortcut accepts drafts and rewinds but excludes side sessions and live or listed subagents', async () => {
  const compiled = await build({
    entryPoints: [fileURLToPath(new URL('../src/client/team.tsx', import.meta.url))],
    bundle: true, write: false, format: 'cjs', jsx: 'automatic', external: ['react', '@deepseek-ai/*'],
  })
  const module = { exports: {} }
  const require = createRequire(import.meta.url)
  runInNewContext(compiled.outputFiles[0].text, { module, require(name) {
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return { IconAgentsOutlineRegular: () => null }
    return require(name)
  } })
  function render(row, subagent = null) {
    return renderToStaticMarkup(createElement(module.exports.TeamButton, {
      sessionId: 'current', team: { t: key => `team.${key}` },
      useSession: select => select({ subagent }),
      useSessions: select => select({ byId: { current: row } }),
      useProjection: key => key === 'agentTeam' ? { enabled: true } : { lastUsed: null },
    }))
  }
  for (const row of [undefined, {}, { blank: true }, { origin: 'rewind' }]) {
    assert.match(render(row), /aria-label="team.command.title"/)
    assert.equal(render(row, {}), '')
  }
  for (const origin of ['subagent', 'side']) assert.equal(render({ origin }), '', origin)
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
