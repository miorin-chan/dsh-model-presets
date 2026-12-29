import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadTarget, startDemoConversation } from '../../../packages/dsh-plugin-shots/dist/index.js'
import { runDisposableWebProfile } from '../../../tools/dsh-web-drive/lib/harness.mts'
import { byLabel, bySel, dismissWelcomeNotice } from '../../../tools/dsh-web-drive/lib/page.mts'

const fixture = await loadTarget(resolve(import.meta.dirname, 'shots.mts'))
assert.equal(fixture.kind, 'pilot')
const trigger = byLabel('选择模型，当前')
for (const [theme, width, height, mobile, slider] of [
  ['light', 390, 844, true, true], ['dark', 320, 568, true, true],
  ['dark', 320, 568, true, false], ['light', 1200, 860, false, true],
] as const) {
  await runDisposableWebProfile({
    plugins: [fixture.pluginDir], theme, viewport: { width, height, mobile, deviceScaleFactor: 1 },
    environment: {
      async seed(dirs, context) {
        await fixture.pilot.seed!(dirs, context)
        if (theme === 'dark') {
          const extra = Array.from({ length: 7 }, (_, i) => `      - { provider: mock, model: missing/${i} }\n`)
          const patch = resolve(dirs.home, 'profiles/web/cordis.patch.yml')
          const config = (await readFile(patch, 'utf8')).replace('usePresetSlider: true', `usePresetSlider: ${slider}`)
          await writeFile(patch, config + extra.join(''))
        }
      },
    },
  }, async ({ page }) => {
    await dismissWelcomeNotice(page)
    await startDemoConversation(page)
    async function rotate() {
      await page.session.send('Emulation.setDeviceMetricsOverride', { width: height, height: width, mobile, deviceScaleFactor: 1 })
      await page.waitFor(`innerWidth === ${height}`)
      await page.eval('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
    }
    async function press(target: string) {
      if (!mobile) return page.click(target)
      const point = await page.center(target)
      assert.ok(point, target)
      await page.session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
      await page.session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    async function check(selector: string) {
      await page.waitFor(`Boolean(${bySel(selector)})`)
      const bounds = await page.eval(`(() => {
        const button = (${trigger}).getBoundingClientRect()
        const menu = document.querySelector('[data-model-menu]')
        const card = menu.getBoundingClientRect()
        const left = Math.max(12, Math.min(button.left + (button.width - card.width) / 2, innerWidth - card.width - 12))
        return { width: card.width, offset: card.left - left, top: card.top, gap: button.top - card.bottom,
          overflow: menu.scrollWidth - menu.clientWidth, row: document.querySelector('${selector}').clientHeight }
      })()`) as Record<string, number>
      console.log(await page.eval('innerWidth'), selector, bounds)
      assert.ok(Math.abs(bounds.gap - 8) < 1 && Math.abs(bounds.offset) < 1, 'menu follows the model button')
      assert.ok(bounds.top >= 12 && !bounds.overflow, 'menu fits the viewport')
      if (selector === '.dsmp-slider') assert.equal(bounds.row, mobile ? 44 : 40)
    }
    async function scrollToLast(selector: string) {
      assert.ok(await page.eval(`(() => {
        const last = document.querySelector('${selector}:last-child')
        last.scrollIntoView({ block: 'end' })
        const rect = last.getBoundingClientRect()
        return last.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
      })()`), 'the last preset is reachable')
    }
    await press(trigger)
    if (!slider) {
      await page.waitFor(`Boolean(${bySel('.dsmp-choices')})`)
      await press(bySel('.dsmp-choices button:first-child'))
      await page.waitFor(`!document.querySelector('[data-model-menu]')`)
      await rotate()
      await press(trigger)
      await check('.dsmp-list')
      assert.ok(await page.eval(`document.querySelector('.dsmp-reset') !== null`))
      await scrollToLast('.dsmp-choices button')
      return
    }
    await check('.dsmp-slider')
    if (width === 390) {
      await press(bySel('.dsmp-name'))
      await page.waitFor(`Boolean(${bySel('.dsmp-option')})`)
      await press(bySel('.dsmp-option:nth-child(3)'))
      await page.waitFor(`Boolean(${bySel('.dsmp-slider[aria-valuenow="3"][aria-disabled=false]')})`)
    }
    await press(bySel('.dsmp-name'))
    await check('.dsmp-back')
    if (width === 320) {
      await rotate()
      await check('.dsmp-back')
      await scrollToLast('.dsmp-option')
      assert.ok(await page.eval(`document.querySelector('.dsmp-back').getBoundingClientRect().top >= 12`), 'Back stays visible')
    }
    await press(bySel('.dsmp-back'))
    await page.waitFor(`Boolean(${bySel('.dsmp-effort')})`)
    await press(bySel('.dsmp-effort'))
    await check('.dsmp-links')
    await press(bySel('[data-model-menu] > [role=menuitem]'))
    await check('[data-model-menu] [role=menu]')
  })
}
