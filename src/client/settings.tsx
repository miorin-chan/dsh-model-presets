import { useEffect, useId, useRef, useState } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Button, IconPlusOutlineRegular, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { KnobRow, KnobsPanel } from '@miorin/dsh-plugin-knobs-ui'
import { NS, PACKAGE_NAME, saveSlider, sliderAvailable, type Groups, type Preset, type SaveResult } from './presets.js'
import { usePresets, type PresetActions } from './overlay.js'
import { RecentPresets } from './recent-presets.js'

type Props = PropsRuntime<'plugins.bundle.config'> & PropsLocale<typeof NS> & PresetActions
  & { loadGroups: () => Promise<Groups> }

type Change = { kind: 'slider'; enabled: boolean } | { kind: 'recent'; preset: Preset }

export function PresetSettings(props: Props) {
  return props.view === 'page' ? <SettingsBody {...props} /> : null
}

function SettingsBody({ t, useSessions, open, presetForm, loadGroups }: Props) {
  const { status, writable, slider, presets, revision, save } = usePresets(presetForm)
  const sliderHintId = useId()
  const presetHeading = useRef<HTMLSpanElement>(null)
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
  const hasModels = groups.some(group => group.models.length)
  const busy = pending !== undefined || status === 'loading' || catalog === 'loading'
  const locked = !writable || pending !== undefined
  const checked = pending?.kind === 'slider' ? pending.enabled : slider
  const recentFailure = failure?.kind === 'recent' ? t(failure.reason) : undefined
  const hint = checked && status === 'ready' && !sliderAvailable(checked, presets) ? t('sliderHint') : undefined
  const message = status === 'loading' || catalog === 'loading' ? t('loading')
    : catalog === 'failed' ? t('loadFailed') : !writable ? t('readOnly') : !hasModels ? t('unavailable') : recentFailure
  const hasPresets = presets.length > 0
  const heading = status !== 'ready' ? t('presets') : hasPresets ? `${t('presets')} (${presets.length})` : t('empty')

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
  return <KnobsPanel scope={PACKAGE_NAME} data-model-presets="">
    <KnobRow title={t('useSlider')} description={hint} descriptionId={sliderHintId}
      onTitleClick={locked ? undefined : toggleSlider}
      feedback={failure?.kind === 'slider' ? { text: t(failure.reason), tone: 'alert' } : undefined}
      control={<Switch label={t('useSlider')} checked={checked} disabled={locked}
        describedBy={hint ? sliderHintId : undefined} onChange={toggleSlider} />} />
    <KnobRow title={<span tabIndex={-1} ref={presetHeading}>{heading}</span>}
      feedback={message ? { text: message, tone: recentFailure || catalog === 'failed' ? 'alert' : 'status' } : undefined}
      control={catalog === 'failed'
        ? <Button size="sm" variant="outline" onClick={() => setAttempt(n => n + 1)}>{t('retry')}</Button>
        : <>
          {hasPresets && <Button size="sm" variant="outline" disabled={busy}
            onClick={() => { setFailure(undefined); open({ start: 'list', groups }) }}>{t('manage')}</Button>}
          {writable && <Button size="sm" variant="outline" disabled={busy || !hasModels}
            title={t('addPreset')} aria-label={t('addPreset')} onClick={() => { setFailure(undefined); open({ start: 'add', groups }) }}>
            <IconPlusOutlineRegular size={16} aria-hidden="true" />{!hasPresets && t('addPreset')}
          </Button>}
        </>} />
    {writable && hasModels && <RecentPresets mode="settings" {...{ t, groups, presets, useSessions }}
      focusPresets={() => presetHeading.current?.focus({ preventScroll: true })}
      disabled={busy} saving={pending?.kind === 'recent' ? pending.preset : undefined}
      choose={preset => { void persist({ kind: 'recent', preset }) }} />}
  </KnobsPanel>
}
