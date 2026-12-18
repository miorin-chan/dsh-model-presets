import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'
// Bundled schema constructors from @deepseek-ai/schemastery 3.20.1, src/index.ts.
import Schema from '@deepseek-ai/schemastery'

/** Route identifiers are opaque. In particular, a model id can contain slashes. */
const identifier = () => Schema.string().pattern(/\S/)

export const Config = Schema.object({
  presets: Schema.array(Schema.object({
    provider: identifier().required(),
    model: identifier().required(),
    reasoningEffort: identifier(),
    name: Schema.string().max(80),
  })).default([]).volatile(),
})

/** The plugin page and the composer share one revisioned Settings form. */
export function apply(ctx: Context): void {
  ctx.inject(['settings'], scope => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
  })
}
