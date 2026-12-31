import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'
// Bundled schema constructors from @deepseek-ai/schemastery 3.20.1, src/index.ts.
import { disableAutoSettingsForm } from '@miorin/dsh-plugin-knobs-ui/host'
import Schema from '@deepseek-ai/schemastery'

/** Route identifiers are opaque. In particular, a model id can contain slashes. */
const identifier = () => Schema.string().pattern(/\S/)

export const Config = Schema.object({
  usePresetSlider: Schema.boolean().default(true).volatile(),
  presets: Schema.array(Schema.object({
    provider: identifier().required(),
    model: identifier().required(),
    reasoningEffort: identifier(),
    // Read legacy rows unchanged. The custom editor writes selection fields only.
    name: Schema.string().max(80).hidden(),
  })).default([]).volatile(),
  acpPresets: Schema.dict(Schema.array(Schema.object({
    model: identifier().required(),
    // A real ACP choice may be the empty string. Omission means only set the model.
    effort: Schema.string(),
  }))).default({}).volatile(),
})

/** The plugin page and the composer share one revisioned Settings form. */
export function apply(ctx: Pick<Context, 'fiber' | 'inject'>): void {
  disableAutoSettingsForm(ctx)
}
