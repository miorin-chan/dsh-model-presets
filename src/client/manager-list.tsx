import { useEffect, useState, type DragEvent } from 'react'
import {
  AnimatedRows, Button, IconChevronDownOutlineRegular, IconChevronUpOutlineRegular,
  IconDragDotsFillRegular, IconEditOutlineRegular, IconTrashOutlineRegular, useRowDragPreview,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { Translate } from './labels.js'
import { choiceKey, describe, type Groups, type Preset } from './presets.js'

export function Summary({ title, detail, unavailable }: ReturnType<typeof describe>) {
  return <div className="dsmp-summary">
    <div className="dsmp-summary-title">{title}</div>
    {detail && <div>{detail}</div>}
    {unavailable && <div className="dsmp-issue">{unavailable}</div>}
  </div>
}

interface ListProps {
  t: Translate
  groups: Groups
  presets: readonly Preset[]
  revision: number
  locked: boolean
  edit: (index: number) => void
  remove: (index: number) => void
  move: (from: number, to: number, revision: number) => void
}

type Drag = { from: number; revision: number; to: number }

/** Resolve the gap under the pointer into the insertion index after removing the source. */
function destination(event: DragEvent, from: number, index: number) {
  const { top, height } = event.currentTarget.getBoundingClientRect()
  const gap = index + Number(event.clientY >= top + height / 2)
  return gap > from ? gap - 1 : gap
}

export function PresetList({ t, groups, presets, revision, locked, edit, remove, move }: ListProps) {
  const [drag, setDrag] = useState<Drag>()
  const preview = useRowDragPreview('dsmp-drag-preview')
  const draggable = !locked && presets.length > 1
  const finishDrag = () => {
    preview.clear()
    setDrag(undefined)
  }
  // A remote edit can remove the drag source before the browser dispatches dragend.
  useEffect(() => {
    if (drag && (drag.revision !== revision || !draggable)) {
      preview.clear()
      setDrag(undefined)
    }
  }, [drag, revision, draggable, preview])

  if (!presets.length) return <div className="dsmp-empty">{t('empty')}</div>
  const keys = presets.map(choiceKey)
  const rowKeys = keys.map((key, i) => keys.indexOf(key) === i ? key : `${key}:${i}`)
  return <AnimatedRows className="dsmp-rows" role="list" label={t('presets')}
    rowKeys={rowKeys} ready resetKey="dsmp">
    {presets.map((preset, index) => {
      const key = choiceKey(preset)
      const summary = describe(groups, preset, t)
      const drop = drag && !locked && drag.revision === revision && drag.to === index && drag.from !== index
        ? drag.from < index ? 'after' : 'before' : undefined
      const actions = [
        { id: 'moveUp', Icon: IconChevronUpOutlineRegular, run: () => move(index, index - 1, revision), disabled: index === 0 },
        { id: 'moveDown', Icon: IconChevronDownOutlineRegular, run: () => move(index, index + 1, revision), disabled: index === presets.length - 1 },
        { id: 'edit', Icon: IconEditOutlineRegular, run: () => edit(index), disabled: false },
        { id: 'remove', Icon: IconTrashOutlineRegular, run: () => remove(index), disabled: false },
      ] as const
      return <div role="listitem" className="dsmp-row" key={rowKeys[index]} data-row-key={key}
        data-drop={drop} data-dragging={drag?.from === index || undefined}
        onDragOver={event => {
          if (!drag || !draggable) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          const to = destination(event, drag.from, index)
          if (to !== drag.to) setDrag({ ...drag, to })
        }}
        onDrop={event => {
          if (!drag || !draggable) return
          event.preventDefault()
          finishDrag()
          move(drag.from, destination(event, drag.from, index), drag.revision)
        }}>
        <div className="dsmp-grip" draggable={draggable} title={draggable ? t('drag') : undefined}
          onDragStart={event => {
            if (!draggable) return event.preventDefault()
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('application/x-dsh-model-preset', String(index))
            preview.start(event, event.currentTarget.parentElement ?? undefined)
            setDrag({ from: index, revision, to: index })
          }} onDragEnd={finishDrag}>
          <IconDragDotsFillRegular size={16} aria-hidden="true" />
        </div>
        <Summary {...summary} unavailable={keys.indexOf(key) === index ? summary.unavailable
          : t('duplicateAt', { index: keys.indexOf(key) + 1 })} />
        <div className="dsmp-row-actions">
          {actions.map(({ id, Icon, disabled, run }) => (
            <Button key={id} size="sm" data-action={id} className={id === 'remove' ? 'dsmp-danger' : undefined}
              aria-label={`${t(id)} ${summary.title} ${summary.detail}`} title={t(id)} disabled={locked || disabled} onClick={run}>
              <Icon size={16} aria-hidden="true" />
            </Button>
          ))}
        </div>
      </div>
    })}
  </AnimatedRows>
}
