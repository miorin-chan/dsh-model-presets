import { useEffect, useId, useMemo, useState } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Button, IconCheckOutlineRegular, IconPlusOutlineRegular, StateDot, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { KnobItem, KnobRow, KnobsPanel } from '@miorin/dsh-plugin-knobs-ui'
import { NS, PACKAGE_NAME, choiceKey, describe, sameChoice, saveSlider, type Groups, type Preset, type SaveResult } from './presets.js'
import { usePresets, type PresetActions } from './overlay.js'
import { RECENT_LIMIT, recentChoices } from './recent.js'

type Props = PropsRuntime<'plugins.bundle.config'> & PropsLocale<typeof NS> & PresetActions
  & { loadGroups: () => Promise<Groups> }

type Change = { kind: 'slider'; enabled: boolean } | { kind: 'recent'; preset: Preset }

export function PresetSettings(props: Props) {
  return props.view === 'page' ? <SettingsBody {...props} /> : null
}

/** The activity summary is read on this page only, never when opening the model menu. */
function SettingsBody({ t, useSessions, open, presetForm, loadGroups }: Props) {
  const { status, writable, slider, presets, revision, save } = usePresets(presetForm)
  const sliderHintId = useId()
  const list = useSessions(state => state)
  const recent = useMemo(() => recentChoices(list), [list])
  const [expanded, setExpanded] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [catalog, setCatalog] = useState<Groups | 'loading' | 'failed'>('loading')
  const [pending, setPending] = useState<Change>()
  const [failure, setFailure] = useState<{ kind: Change['kind']; reason: Exclude<SaveResult, 'ok'> }>()
  useEffect(() => {
    let active = true
    setCatalog('loading')
    void loadGroups().then(groups => { if (active) setCatalog(groups) }, () => { if (active) setCatalog('failed') })
    return () => { active = false }
  }, [loadGroups, attempt])

  const groups = typeof catalog === 'string' ? [] : catalog
  const busy = pending !== undefined || status === 'loading' || catalog === 'loading'
  const locked = !writable || pending !== undefined
  const checked = pending?.kind === 'slider' ? pending.enabled : slider
  const recentFailure = failure?.kind === 'recent' ? t(failure.reason) : undefined
  const message = status === 'loading' || catalog === 'loading' ? t('loading')
    : catalog === 'failed' ? t('loadFailed') : !writable ? t('readOnly') : recentFailure
  const heading = presets.length ? `${t('presets')} (${presets.length})` : t('empty')
  const saved = presets.map(p => {
    const row = describe(groups, p, t)
    return [row.title, row.detail].filter(Boolean).join(' · ')
  })

  async function persist(change: Change) {
    if (locked) return
    setFailure(undefined)
    if (change.kind === 'recent' && slider) {
      open({ start: 'add', groups, current: change.preset })
      return
    }
    setPending(change)
    try {
      const result = change.kind === 'slider' ? await saveSlider(presetForm, change.enabled, revision)
        : await save([...presets, change.preset], revision)
      if (result !== 'ok') setFailure({ kind: change.kind, reason: result })
    } catch {
      setFailure({ kind: change.kind, reason: 'saveFailed' })
    } finally {
      setPending(undefined)
    }
  }

  const toggleSlider = () => { void persist({ kind: 'slider', enabled: !checked }) }
  return <KnobsPanel scope={PACKAGE_NAME} data-model-presets="" styles={STYLES}>
    <KnobRow title={t('useSlider')} description={t('sliderHint')} descriptionId={sliderHintId}
      onTitleClick={locked ? undefined : toggleSlider}
      feedback={failure?.kind === 'slider' ? { text: t(failure.reason), tone: 'alert' } : undefined}
      control={<Switch label={t('useSlider')} checked={checked} disabled={locked}
        describedBy={sliderHintId} onChange={toggleSlider} />} />
    <KnobRow title={heading} description={saved.length ? <span className="dsmp-preview">{saved.join(slider ? ' → ' : ' / ')}</span> : undefined}
      feedback={message ? { text: message, tone: recentFailure || catalog === 'failed' ? 'alert' : 'status' } : undefined}
      control={<>
        {catalog === 'failed' && <Button size="sm" variant="outline" onClick={() => setAttempt(n => n + 1)}>{t('retry')}</Button>}
        {presets.length > 0 && <Button size="sm" variant="outline" disabled={busy}
          onClick={() => { setFailure(undefined); open({ start: 'list', groups }) }}>{t('manage')}</Button>}
        <Button size="sm" variant="outline" disabled={!writable || busy || !groups.length}
          icon={<IconPlusOutlineRegular />} onClick={() => { setFailure(undefined); open({ start: 'add', groups }) }}>{t('addPreset')}</Button>
      </>} />
    <KnobItem>
      <div className="dsmp-recent-title">{t('recent')}</div>
      <div className="dsmp-note">{t('recentHint', { limit: RECENT_LIMIT })}</div>
      {recent.length === 0 && <div className="dsmp-note">{t(list.phase === 'pending' ? 'loading' : 'noRecent')}</div>}
      {(expanded ? recent : recent.slice(0, 5)).map(({ preset, count }) => {
        const key = choiceKey(preset)
        const { title, detail, unavailable } = describe(groups, preset, t)
        const alreadySaved = presets.some(p => sameChoice(p, preset))
        const saving = pending?.kind === 'recent' && sameChoice(pending.preset, preset)
        const action = alreadySaved ? t('saved') : t('add')
        return <div className="dsmp-suggestion" key={key}>
          <div>
            <div className="dsmp-model">{title}</div>
            <div className="dsmp-note">{[detail, t('recentCount', { count }), typeof catalog !== 'string' && unavailable].filter(Boolean).join(' · ')}</div>
          </div>
          <Button size="sm" variant={alreadySaved ? 'ghost' : 'outline'}
            aria-label={`${action} ${title} · ${detail}`} disabled={!writable || busy || alreadySaved || !!unavailable}
            icon={saving ? <StateDot state="ongoing" /> : alreadySaved ? <IconCheckOutlineRegular /> : undefined}
            onClick={() => { void persist({ kind: 'recent', preset }) }}>{action}</Button>
        </div>
      })}
      {recent.length > 5 && <Button size="sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {t(expanded ? 'less' : 'more')}
      </Button>}
    </KnobItem>
  </KnobsPanel>
}

const STYLES = `
.dsmp-recent-title { font-size: 13.5px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsmp-note { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }
.dsmp-preview { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dsmp-suggestion { display: grid; align-items: center; grid-template-columns: minmax(0,1fr) auto; gap: 8px; padding: 8px 0; }
.dsmp-model { font-size: 13px; line-height: 19px; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary); }
`
