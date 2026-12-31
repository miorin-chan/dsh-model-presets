import { useState } from 'react'
import { Button, IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Translate } from './labels.js'
import { describe, offeredEfforts, optionLabel, providerName, type Groups, type Preset } from './presets.js'

function Picker<Id extends string | undefined>({ t, label, options, id, disabled, select, initialFocus }: {
  t: Translate
  label: string
  options: readonly { id: Id; name: string }[]
  id: Id
  disabled: boolean
  initialFocus?: boolean
  select: (id: Id) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const names = new Set<string>()
  const repeated = new Set<string>()
  for (const item of options) {
    const label = item.name || item.id || t('followDefault')
    if (names.has(label)) repeated.add(label)
    names.add(label)
  }
  // Menu needs a string key. Keep the original (possibly empty or omitted) ID for search, labels and writes.
  const choices = options.map(({ id: value, name }, index) => {
    const title = name || value || t('followDefault')
    const label = value ? optionLabel(value, title, repeated.has(title)) : title
    return { id: String(index), label, value }
  })
  // Keep displaying the original identifier while repairing a missing catalog entry.
  const match = choices.find(item => item.value === id)
  const selected = match?.label ?? (id || t('followDefault'))
  const search = choices.length > 4
  const needle = search ? query.trim().toLowerCase() : ''
  const items = choices.filter(option => option.label.toLowerCase().includes(needle) || option.value?.toLowerCase().includes(needle))
  const close = () => {
    setQuery('')
    setOpen(false)
  }
  return <div className="dsmp-field">
    <span>{label}</span>
    <Menu portal align="end" minWidthFromAnchor maxVisibleRows={8} autoFocus
      selectedId={match?.id} className="dsmp-anchor" items={items}
      open={open && !disabled} onClose={close}
      search={search ? {
        label: t('search'), value: query, onChange: setQuery, emptyMessage: t('noResults'), skipAutoFocusOnTouch: true,
      } : undefined}
      onSelect={key => {
        close()
        const item = choices[Number(key)]
        if (item && item.value !== id) select(item.value)
      }}
      anchor={<Button variant="outline" size="sm" className="dsmp-choice" title={selected}
        data-modal-autofocus={initialFocus && !disabled && options.length ? '' : undefined}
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
  const providers = groups.filter(item => item.id !== undefined).filter(item => item.models.length)
  const group = groups.find(item => item.id === value.provider)
  const efforts = offeredEfforts(groups, value)
  const { provider, model, reasoningEffort } = value
  const acp = provider === undefined
  const unknown = acp && group?.models.some(item => item.id === model && !item.reasoning)
  return <>
    {!acp && <Picker t={t} label={t('provider')} id={provider} disabled={locked} initialFocus
      options={providers.map(item => ({ id: item.id, name: providerName(item, t) }))}
      select={id => {
        const first = providers.find(item => item.id === id)?.models[0]
        if (first) change({ provider: id, model: first.id })
      }} />}
    <Picker t={t} label={t('model')} id={model} disabled={locked} initialFocus={acp} options={group?.models ?? []}
      select={id => change({ provider, model: id })} />
    {(efforts.length > 0 || reasoningEffort !== undefined) && (
      <Picker t={t} label={t('effort')} id={reasoningEffort} disabled={locked}
        options={[{ id: undefined, name: t(acp ? 'modelOnly' : 'followDefault') }, ...efforts]}
        select={id => change({ provider, model, ...id === undefined ? {} : { reasoningEffort: id } })} />
    )}
    {unknown && <div className="dsmp-empty">{t('checkEffort')}</div>}
  </>
}

/** The positions are gaps in the list after removing the item being edited. */
export function PositionPicker({ t, groups, others, position, locked, slider, change }: {
  t: Translate
  groups: Groups
  others: readonly Preset[]
  slider: boolean
  position: number
  locked: boolean
  change: (index: number) => void
}) {
  if (!others.length) return null
  const count = others.length + 1
  const options = Array.from({ length: count }, (_, index) => {
    const step = slider ? t('step', { index: index + 1, count }) : `${index + 1} / ${count}`
    const next = others[index]
    if (!next) return { id: String(index), name: slider ? `${step} · ${t('last')}` : step }
    const { title, detail } = describe(groups, next, t)
    const before = t('before', { preset: [title, detail].filter(Boolean).join(' · ') })
    return { id: String(index), name: `${step} · ${before}` }
  })
  return <div>
    <Picker t={t} label={t('position')} id={String(position)} options={options}
      disabled={locked} select={id => change(Number(id))} />
    {slider && <div className="dsmp-order-hint">{t('orderHint')}</div>}
  </div>
}
