import { useState } from 'react'
import { Button, IconChevronDownOutlineRegular, Input, isMobileDevice, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Translate } from './labels.js'
import { offeredEfforts, optionLabel, providerName, type Groups, type Preset } from './presets.js'

type Option = { id: string; name: string }

function Picker({ t, label, options, id, disabled, select }: {
  t: Translate
  label: string
  options: readonly Option[]
  id: string
  disabled: boolean
  select: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const names = new Set<string>()
  const repeated = new Set<string>()
  for (const item of options) {
    const label = item.name || item.id
    if (names.has(label)) repeated.add(label)
    names.add(label)
  }
  const choices = options.map(({ id, name }) => ({
    id, label: optionLabel(id, name, repeated.has(name || id)),
  }))
  // Keep displaying the original identifier while repairing a missing catalog entry.
  const selected = choices.find(item => item.id === id)?.label ?? id
  const search = choices.length > 4
  const needle = search ? query.trim().toLowerCase() : ''
  const items = choices.filter(option => option.label.toLowerCase().includes(needle) || option.id.toLowerCase().includes(needle))
  const close = () => {
    setQuery('')
    setOpen(false)
  }
  return <div className="dsmp-field">
    <span>{label}</span>
    <Menu portal align="end" minWidthFromAnchor maxVisibleRows={8} autoFocus
      selectedId={id} className="dsmp-anchor" items={items}
      open={open && !disabled} onClose={close}
      search={search ? {
        label: t('search'), value: query, onChange: setQuery, emptyMessage: t('noResults'), skipAutoFocusOnTouch: true,
      } : undefined}
      onSelect={value => {
        close()
        if (value !== id) select(value)
      }}
      anchor={<Button variant="outline" size="sm" className="dsmp-choice" title={selected}
        aria-label={`${label} ${selected}`} aria-haspopup="menu" aria-expanded={open && !disabled}
        disabled={disabled || !options.length} onClick={() => open ? close() : setOpen(true)}>
        <span>{selected || t('unavailable')}</span><IconChevronDownOutlineRegular size={12} aria-hidden="true" />
      </Button>} />
  </div>
}

export function Editor({ t, groups, value, locked, change }: {
  t: Translate
  groups: Groups
  value: Preset
  locked: boolean
  change: (next: Preset) => void
}) {
  const providers = groups.filter(item => item.models.length)
  const group = providers.find(item => item.id === value.provider)
  const efforts = offeredEfforts(groups, value)
  const { name, provider, model, reasoningEffort } = value
  return <>
    <label className="dsmp-field">
      <span>{t('name')}</span>
      <Input data-modal-autofocus={!isMobileDevice() && !locked ? '' : undefined} value={name ?? ''}
        maxLength={80} placeholder={t('autoName')} disabled={locked} autoComplete="off"
        onChange={event => change({ ...value, name: event.target.value })} />
    </label>
    <Picker t={t} label={t('provider')} id={provider} disabled={locked}
      options={providers.map(item => ({ id: item.id, name: providerName(item, t) }))}
      select={id => {
        const first = providers.find(item => item.id === id)?.models[0]
        if (first) change({ name, provider: id, model: first.id })
      }} />
    <Picker t={t} label={t('model')} id={model} disabled={locked} options={group?.models ?? []}
      select={id => change({ name, provider, model: id })} />
    {(efforts.length > 0 || reasoningEffort !== undefined) && (
      <Picker t={t} label={t('effort')} id={reasoningEffort ?? ''} disabled={locked}
        options={[{ id: '', name: t('followDefault') }, ...efforts]}
        select={id => change({ name, provider, model, ...(id ? { reasoningEffort: id } : {}) })} />
    )}
  </>
}
