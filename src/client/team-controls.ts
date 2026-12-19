import type { RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'

type TeamKey = 'command.title' | 'mode.on' | 'mode.off' | 'mode.failed' | 'mode.description'
  | 'disable.title' | 'disable.description' | 'disable.warning' | 'disable.cancel' | 'disable.confirm' | 'disable.close'

/** Bind to the originating session before the model menu closes for confirmation. */
export function teamControls(t: (key: TeamKey, params?: Record<string, string>) => string,
  setEnabled: (enabled: boolean) => Promise<RemoteResult<void>>) {
  async function save(enabled: boolean): Promise<string | null> {
    try {
      const result = await setEnabled(enabled)
      return result.ok ? null : t('mode.failed', { message: result.error.message })
    } catch (error) {
      return t('mode.failed', { message: error instanceof Error ? error.message : String(error) })
    }
  }
  return { t, save }
}

export type TeamControls = ReturnType<typeof teamControls>

export function teamAction(enabled: boolean, hasRequests: boolean | undefined, locked: boolean) {
  if (locked || hasRequests === undefined) return 'disabled'
  if (!enabled) return 'enable'
  return hasRequests ? 'confirm' : 'disable'
}
