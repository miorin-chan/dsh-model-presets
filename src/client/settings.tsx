import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Button, IconPlusOutlineRegular, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { KnobRow, KnobsPanel } from '@miorin/dsh-plugin-knobs-ui'
import { NS, PACKAGE_NAME, presetsFor, savePresets, saveSlider, sliderAvailable, type Groups, type Preset, type SaveResult } from './presets.js'
import { acpGroup, type AcpSource } from './acp.js'
import { usePresets, type PresetActions } from './overlay.js'
import { RecentPresets } from './recent-presets.js'

type Props = PropsRuntime<'plugins.bundle.config'> & PropsLocale<typeof NS> & PresetActions
  & { loadGroups: () => Promise<Groups>; acp: AcpSource }

type Change = { kind: 'slider'; enabled: boolean } | { kind: 'recent'; preset: Preset; profileId?: string }
type Failure = { change: Change; reason: Exclude<SaveResult, 'ok'> }

export function PresetSettings(props: Props) {
  return props.view === 'page' ? <SettingsBody {...props} /> : null
}

function SettingsBody({ t, useSessions, open, presetForm, loadGroups, acp }: Props) {
  const { status, writable, slider, presets, revision, config } = usePresets(presetForm)
  const { profiles, observedCatalogs } = useSyncExternalStore(acp.subscribe, acp.getSnapshot)
  const agents = new Map(profiles.map(({ id, label }) => [id, label]))
  for (const id of Object.keys(config?.acpPresets ?? {})) if (!agents.has(id)) agents.set(id, id)
  const sliderHintId = useId()
  const [attempt, setAttempt] = useState(0)
  const [catalog, setCatalog] = useState<Groups | 'loading' | 'failed'>('loading')
  const [pending, setPending] = useState<Change>()
  const [failure, setFailure] = useState<Failure>()
  useEffect(() => {
    let active = true
    setCatalog('loading')
    void loadGroups().then(groups => { if (active) setCatalog(groups) }, () => { if (active) setCatalog('failed') })
    return () => { active = false }
  }, [loadGroups, attempt])

  const locked = !writable || pending !== undefined
  const checked = pending?.kind === 'slider' ? pending.enabled : slider
  const condition = !checked ? undefined : agents.size ? t('sliderListsHint')
    : !sliderAvailable(checked, presets) ? t('sliderHint') : undefined
  const order = t(checked ? 'orderHint' : 'listOrderHint')
  const hint = status !== 'ready' ? undefined : condition ? <>{condition}<br />{order}</> : order

  async function persist(change: Change) {
    if (locked) return
    setFailure(undefined)
    setPending(change)
    try {
      const result = change.kind === 'slider' ? await saveSlider(presetForm, change.enabled, revision)
        : await savePresets(presetForm, [...presetsFor(config, change.profileId), change.preset], revision, change.profileId)
      if (result !== 'ok') setFailure({ change, reason: result })
    } catch {
      setFailure({ change, reason: 'saveFailed' })
    } finally {
      setPending(undefined)
    }
  }

  const toggleSlider = () => { void persist({ kind: 'slider', enabled: !checked }) }
  const shared = { t, useSessions, acp, status, writable, pending, failure, persist, slider,
    open: (request: Parameters<typeof open>[0]) => { setFailure(undefined); open(request) },
  }
  return <KnobsPanel scope={PACKAGE_NAME} data-model-presets="">
    <KnobRow title={t('useSlider')} description={hint} descriptionId={sliderHintId}
      onTitleClick={locked ? undefined : toggleSlider}
      feedback={failure?.change.kind === 'slider' ? { text: t(failure.reason), tone: 'alert' } : undefined}
      control={<Switch label={t('useSlider')} checked={checked} disabled={locked}
        describedBy={hint ? sliderHintId : undefined} onChange={toggleSlider} />} />
    <Section {...shared} presets={presets} catalog={catalog} retry={() => setAttempt(n => n + 1)} />
    {[...agents].map(([profileId, label]) => {
      const catalog = observedCatalogs && Object.hasOwn(observedCatalogs, profileId) ? observedCatalogs[profileId] : undefined
      const repeated = profiles.some(agent => agent.id !== profileId && agent.label === label)
      const name = repeated ? `${label} · ${profileId}` : label
      return <Section {...shared} key={profileId} profileId={profileId} catalog={[acpGroup(profileId, name, catalog)]}
        presets={presetsFor(config, profileId)} />
    })}
  </KnobsPanel>
}

type SectionProps = Pick<Props, 't' | 'useSessions' | 'open' | 'acp'> & {
  status: ReturnType<typeof usePresets>['status']
  writable: boolean
  slider: boolean
  pending?: Change
  failure?: Failure
  persist: (change: Change) => void
  presets: readonly Preset[]
  profileId?: string
  catalog: Groups | 'loading' | 'failed'
  retry?: () => void
}

function Section({
  t, useSessions, open, acp, status, writable, slider, pending, failure, persist, presets, profileId, catalog, retry,
}: SectionProps) {
  const presetHeading = useRef<HTMLSpanElement>(null)
  const groups = typeof catalog === 'string' ? [] : catalog
  const hasModels = groups.some(group => group.models.length)
  const busy = pending !== undefined || status === 'loading' || catalog === 'loading'
  const recentFailure = failure?.change.kind === 'recent' && failure.change.profileId === profileId ? t(failure.reason) : undefined
  const message = status === 'loading' || catalog === 'loading' ? t('loading')
    : catalog === 'failed' ? t('loadFailed') : !writable ? t('readOnly')
      : !hasModels ? t(profileId === undefined ? 'unavailable' : 'loadAgent') : recentFailure
  const hasPresets = presets.length > 0
  const heading = profileId !== undefined ? `ACP · ${groups[0].name} (${presets.length})`
    : status !== 'ready' ? t('presets') : hasPresets ? `${t('presets')} (${presets.length})` : t('empty')
  const label = (action: 'addPreset' | 'manage') => profileId === undefined ? t(action) : `${t(action)} · ${groups[0].name}`
  return <>
    <KnobRow title={<span tabIndex={-1} ref={presetHeading}>{heading}</span>}
      feedback={message ? { text: message, tone: recentFailure || catalog === 'failed' ? 'alert' : 'status' } : undefined}
      control={catalog === 'failed'
        ? <Button size="sm" variant="outline" onClick={retry}>{t('retry')}</Button>
        : <>
          {hasPresets && <Button size="sm" variant="outline" disabled={busy} aria-label={label('manage')}
            onClick={() => open({ start: 'list', groups })}>{t('manage')}</Button>}
          {writable && <Button size="sm" variant="outline" disabled={busy || !hasModels}
            title={t('addPreset')} aria-label={label('addPreset')} onClick={() => open({ start: 'add', groups })}>
            <IconPlusOutlineRegular size={16} aria-hidden="true" />{!hasPresets && t('addPreset')}
          </Button>}
        </>} />
    {writable && hasModels && <RecentPresets mode="settings" {...{ t, groups, presets, useSessions, acp }}
      focusPresets={() => presetHeading.current?.focus({ preventScroll: true })}
      disabled={busy} saving={pending?.kind === 'recent' && pending.profileId === profileId ? pending.preset : undefined}
      choose={preset => slider ? open({ start: 'add', groups, current: preset }) : persist({ kind: 'recent', preset, profileId })} />}
  </>
}
