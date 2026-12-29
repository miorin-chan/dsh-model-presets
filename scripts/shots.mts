import { readFile, writeFile, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pointerAway, setWindowViewport, startDemoConversation, windowTarget, type Page, type Pilot, type SceneContext } from '@miorin/dsh-plugin-shots'

const compact = `document.querySelector('.dsmp-compact')`
const slider = `document.querySelector('.dsmp-slider[role="slider"]')`
const modelButton = (locale: 'zh' | 'en') => `[...document.querySelectorAll('button[aria-label]')].find(button => {
  const label = button.getAttribute('aria-label') ?? ''
  return button.getClientRects().length > 0 && label.startsWith(${JSON.stringify(locale === 'zh' ? '选择模型，当前' : 'Select model, current')})
}) ?? null`

async function openPresetMenu(page: Page, context: SceneContext, requireInsideWindow = false) {
  await startDemoConversation(page, context.locale)
  const trigger = modelButton(context.locale)
  await page.waitFor(`Boolean(${trigger})`)
  const point = await page.click(trigger)
  if (typeof point !== 'object') throw new Error(`Could not open the model menu: ${String(point)}`)
  await page.waitFor(`Boolean(${slider})`, 20_000)
  await page.waitFor(`getComputedStyle(${compact}).opacity === '1'`)
  return page.waitFor(`(() => {
    const card = ${compact}
    const range = ${slider}
    if (!card || !range) return false
    const effort = card.querySelector('.dsmp-effort')?.innerText.trim()
    const model = card.querySelector('.dsmp-name')?.innerText.trim()
    const stops = card.querySelectorAll('.dsmp-stops > .dsmp-dots > .dsmp-stop').length
    const thumb = card.querySelector('.dsmp-thumb')
    const menu = document.querySelector('[data-model-menu]')
    const rect = menu?.getBoundingClientRect()
    if (!effort || !model || stops !== 3 || !thumb || !rect || rect.width <= 0 || rect.height <= 0) return false
    if (${requireInsideWindow} && (rect.top < 0 || rect.bottom > innerHeight)) return false
    return {
      effort, model, stops,
      value: range.getAttribute('aria-valuetext'),
      index: range.getAttribute('aria-valuenow'),
      menu: { width: Math.round(rect.width), height: Math.round(rect.height) },
    }
  })()`, 20_000)
}

const pilot: Pilot = {
  locales: ['zh', 'en'],
  async seed({ home }) {
    const patch = join(home, 'profiles/web/cordis.patch.yml')
    const content = await readFile(patch, 'utf8')
    const renamed = content.replace('name: Fixture model', 'name: DeepSeek')
    const withReasoning = renamed.replace(
      '            input: [text]\n',
      '            input: [text]\n            reasoningEfforts:\n              low: low\n              medium: medium\n              high: high\n',
    )
    if (withReasoning === renamed) throw new Error('Model presets fixture could not add reasoning efforts to the mock model')
    const updated = withReasoning.replace(
      '- id: agent-default-model\n  config:\n    provider: mock\n    model: mock/fixture\n',
      '- id: agent-default-model\n  config:\n    provider: mock\n    model: mock/fixture\n    reasoningEffort: medium\n',
    )
    if (updated === withReasoning) throw new Error('Model presets fixture could not select the medium reasoning effort')
    await writeFile(patch, updated)
    await appendFile(patch, `- id: dsh-model-presets
  config:
    usePresetSlider: true
    presets:
      - provider: mock
        model: mock/fixture
        reasoningEffort: low
      - provider: mock
        model: mock/fixture
        reasoningEffort: medium
      - provider: mock
        model: mock/fixture
        reasoningEffort: high
`)
  },
  scenes: [
    {
      id: 'main',
      async capture(page, context) {
        const witness = await openPresetMenu(page, context)
        const menu = `document.querySelector('[data-model-menu]')`
        return { finder: menu, padding: 0, isolate: true, witness }
      },
    },
    {
      id: 'window',
      explicit: true,
      async capture(page, context) {
        await setWindowViewport(page)
        const witness = await openPresetMenu(page, context, true)
        await pointerAway(page)
        return windowTarget(witness)
      },
    },
  ],
}

export default pilot
