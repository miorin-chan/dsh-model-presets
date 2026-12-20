import { useState } from 'react'
import type {} from '@deepseek-ai/dsh-agent-team/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Button, IconAgentsOutlineRegular, Modal, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { hasSessionRow } from '@miorin/dsh-session-list/catalog'
import type { PresetActions } from './overlay.js'
import { teamAction, type TeamControls } from './team-controls.js'

export type { TeamControls } from './team-controls.js'

type Props = PropsRuntime<'conversation.input.model.pane'> & PresetActions & { team: TeamControls }

export function TeamButton(props: Props) {
  const child = props.useSession(session => session.subagent !== null)
  const allowedByCatalog = props.useSessions(list => {
    const row = list.byId[props.sessionId]
    return row == null || hasSessionRow(row)
  })
  if (child || !allowedByCatalog) return null
  return <RootTeamButton {...props} />
}

function RootTeamButton({ team, useProjection, locked, dismiss, open, reportFailure }: Props) {
  const mode = useProjection('agentTeam')
  const history = useProjection('modelSelection')
  const [saving, setSaving] = useState(false)
  const { t } = team
  const label = t('command.title')
  if (!mode || label === 'command.title') return null
  const action = teamAction(mode.enabled, history && history.lastUsed !== null, locked)
  const description = t('mode.description')
  const title = `${label} · ${t(mode.enabled ? 'mode.on' : 'mode.off')}\n${description}`
  async function toggle() {
    if (saving || action === 'disabled') return
    if (action === 'confirm') {
      dismiss()
      open({ start: 'disableTeam', team })
      return
    }
    setSaving(true)
    const failure = await team.save(action === 'enable')
    setSaving(false)
    if (failure) reportFailure(failure)
  }
  return <button type="button" className="dsmp-icon" title={title} aria-label={label} aria-pressed={mode.enabled}
    aria-description={description} aria-busy={saving} aria-disabled={saving || action === 'disabled'} disabled={action === 'disabled'}
    onClick={event => { event.currentTarget.focus({ preventScroll: true }); void toggle() }}>
    {saving ? <StateDot state="ongoing" /> : <IconAgentsOutlineRegular size={16} aria-hidden="true" />}
  </button>
}

export function ConfirmTeamOff({ team, close }: { team: TeamControls; close: () => void }) {
  const { t } = team
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function confirm() {
    if (saving) return
    setError(null)
    setSaving(true)
    const failure = await team.save(false)
    if (!failure) return close()
    setError(failure)
    setSaving(false)
  }
  return <Modal open tone="warning" title={t('disable.title')} closeLabel={t('disable.close')}
    className="dsmp-confirm" contentClassName="dsmp-confirm-content" onClose={() => { if (!saving) close() }}
    footer={<>
      <Button variant="outline" data-modal-autofocus disabled={saving} onClick={close}>{t('disable.cancel')}</Button>
      <Button variant="primary" disabled={saving} onClick={confirm}>{t('disable.confirm')}</Button>
    </>}>
    <style>{`
      [role=dialog].dsmp-confirm { max-height: 100%; width: min(440px, 100%); }
      .dsmp-confirm-content { min-height: 0; overflow-y: auto; overscroll-behavior: contain; overflow-wrap: anywhere; }
      .dsmp-confirm-copy { display: grid; gap: 12px; color: var(--dsw-alias-label-secondary); font-size: 14px; line-height: 22px; }
      .dsmp-confirm-copy [role=alert] { color: var(--dsw-alias-state-error-primary); }
    `}</style>
    <div className="dsmp-confirm-copy">
      <div>{t('disable.description')}</div>
      <div>{t('disable.warning')}</div>
      {error && <div role="alert">{error}</div>}
    </div>
  </Modal>
}
