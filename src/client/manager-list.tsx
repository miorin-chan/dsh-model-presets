import { useMemo } from 'react'
import {
  AnimatedRows, Button, IconDragDotsFillRegular, IconEditOutlineRegular, IconTrashOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { Translate } from './labels.js'
import { choiceKey, describe, type Groups, type Preset } from './presets.js'
import { rowOffset, usePointerListDrag, type PointerListMove } from '@miorin/workbench-ui/pointer-list-drag'

export function Summary({ title, detail, unavailable }: ReturnType<typeof describe>) {
  return <span className="dsmp-summary">
    <span className="dsmp-summary-title">{title}</span>
    {detail && <span>{detail}</span>}
    {unavailable && <span className="dsmp-issue">{unavailable}</span>}
  </span>
}

interface ListProps {
  t: Translate
  groups: Groups
  presets: readonly Preset[]
  revision: number
  locked: boolean
  slider: boolean
  edit: (index: number) => void
  remove: (index: number) => void
  move: PointerListMove
}

export function PresetList({ t, groups, presets, revision, locked, slider, edit, remove, move }: ListProps) {
  const draggable = !locked && presets.length > 1
  const { preview, start, track, drop, cancel } = usePointerListDrag({
    enabled: draggable,
    revision,
    listSelector: '.dsmp-rows',
    scrollSelector: '.dsmp-body',
    rowSelector: '.dsmp-row',
    move,
  })
  // Pointer frames only change row offsets. Keep catalog lookups out of that path.
  const rows = useMemo(() => {
    const keys = presets.map(choiceKey)
    return presets.map((preset, index) => {
      const key = keys[index]
      const first = keys.indexOf(key)
      const summary = describe(groups, preset, t)
      const issue = first === index ? summary.unavailable : t('duplicateAt', { index: first + 1 })
      const name = [summary.title, summary.detail, issue].filter(Boolean).join(' · ')
      return { key: first === index ? key : `${key}:${index}`, summary, issue, name }
    })
  }, [presets, groups, t])
  if (!presets.length) return <div className="dsmp-empty">{t('empty')}</div>
  return <>
    <p className="dsmp-order-hint">{t(slider ? 'orderHint' : 'listOrderHint')}</p>
    <AnimatedRows className="dsmp-rows" role="list" label={t('presets')}
      rowKeys={rows.map(row => row.key)} ready={!preview} resetKey="dsmp">
      {rows.map(({ key, summary, issue, name }, index) => {
        const lifted = preview?.from === index
        return <div role="listitem" className="dsmp-row" key={key} data-row-key={key}
          data-dragging={lifted || undefined} style={preview ? { transform: `translateY(${rowOffset(preview, index)}px)` } : undefined}>
          {presets.length > 1 && <div className="dsmp-grip" data-action="drag" role="slider" aria-orientation="vertical"
            aria-label={`${t('drag')} · ${name}`} title={t('drag')} aria-disabled={!draggable}
            aria-valuemin={1} aria-valuemax={presets.length} aria-valuenow={(lifted ? preview.to : index) + 1}
            tabIndex={draggable ? 0 : -1} onPointerDown={event => start(event, index)} onPointerMove={track}
            onPointerUp={drop} onPointerCancel={cancel} onLostPointerCapture={cancel} onBlur={cancel}
            onKeyDown={event => {
              if (!draggable || event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey) return
              if (event.key === 'Escape') {
                if (cancel()) event.preventDefault()
                return
              }
              const to = event.key === 'ArrowUp' ? index - 1 : event.key === 'ArrowDown' ? index + 1
                : event.key === 'Home' ? 0 : event.key === 'End' ? presets.length - 1 : undefined
              if (to === undefined) return
              event.preventDefault()
              if (!preview && !event.repeat) void move(index, to, revision)
            }}>
            <IconDragDotsFillRegular size={16} aria-hidden="true" />
          </div>}
          <button type="button" className="dsmp-edit" data-action="edit" aria-label={`${t('edit')} · ${name}`}
            title={t('edit')} disabled={locked} onClick={() => edit(index)}>
            <Summary {...summary} unavailable={issue} />
            <IconEditOutlineRegular size={16} aria-hidden="true" />
          </button>
          <Button size="sm" data-action="remove" className="dsmp-remove" aria-label={`${t('remove')} · ${name}`}
            title={t('remove')} disabled={locked} onClick={() => remove(index)}>
            <IconTrashOutlineRegular size={16} aria-hidden="true" />
          </Button>
        </div>
      })}
    </AnimatedRows>
  </>
}
