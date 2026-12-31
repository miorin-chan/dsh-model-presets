import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { keyboardStop, pointerStop } from './slider-stops.js'

interface SliderProps {
  selectionKey: string | null
  items: readonly { label: string; disabled: boolean }[]
  selected: number
  allowReselect?: boolean
  disabled: boolean
  label: string
  unmatched: string
  onPreview: (index: number | null) => void
  onCommit: (index: number) => void
}

type Gesture = { pointer: number | null; index: number }

export function PresetSlider({ selectionKey, items, selected, allowReselect, disabled, label, unmatched, onPreview, onCommit }: SliderProps) {
  const slider = useRef<HTMLDivElement>(null)
  const stops = useRef<HTMLSpanElement>(null)
  // Pointer events may arrive before React paints the preceding preview.
  const gesture = useRef<Gesture | null>(null)
  const [preview, setPreview] = useState<number | null>(null)
  const locked = disabled || items.length < 2 || items.every(item => item.disabled)
  const index = preview ?? selected
  const value = items[index] ? `${items[index].label} · ${index + 1}/${items.length}` : unmatched
  const position = (i: number) => `${100 * i / (items.length - 1)}%`

  function show(next: number, pointer: number | null) {
    if (!items[next] || (gesture.current?.index === next && gesture.current.pointer === pointer)) return
    gesture.current = { pointer, index: next }
    setPreview(next)
    onPreview(next)
  }

  function cancel() {
    const active = gesture.current
    if (!active) return
    gesture.current = null
    if (active.pointer !== null && slider.current?.hasPointerCapture?.(active.pointer)) {
      slider.current?.releasePointerCapture?.(active.pointer)
    }
    setPreview(null)
    onPreview(null)
  }

  function confirm(next: number) {
    cancel()
    if (!locked && (next !== selected || allowReselect) && items[next] && !items[next].disabled) onCommit(next)
  }

  // Keep the thumb mounted through acknowledgement so a fast response does not cut its motion short.
  useLayoutEffect(() => { cancel() }, [selectionKey, locked])
  useEffect(() => {
    if (preview === null) return
    const view = slider.current?.ownerDocument.defaultView
    view?.addEventListener('blur', cancel)
    return () => view?.removeEventListener('blur', cancel)
  }, [locked, preview, onPreview])

  function atPointer(event: PointerEvent, previous?: number) {
    const rect = stops.current!.getBoundingClientRect()
    return pointerStop(event.clientX - rect.left, rect.width, items.length, previous)
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (locked || event.button !== 0 || gesture.current?.pointer != null) return
    const next = atPointer(event)
    if (next < 0) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture?.(event.pointerId)
    show(next, event.pointerId)
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.pointer !== event.pointerId) return
    const { top, bottom } = event.currentTarget.getBoundingClientRect()
    if (event.clientY < top - 42 || event.clientY > bottom + 42) return cancel()
    confirm(atPointer(event, gesture.current.index))
  }

  function keyDown(event: KeyboardEvent) {
    if (locked || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
    const { key } = event
    // A second Escape without an active preview belongs to the surrounding menu.
    if (key === 'Escape' && !gesture.current) return
    if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape', 'Enter', ' '].includes(key)) return
    event.preventDefault()
    event.stopPropagation()
    if (key === 'Escape') return cancel()
    if (gesture.current?.pointer != null) return
    if (key === 'Enter' || key === ' ') {
      if (!event.repeat && (gesture.current || allowReselect)) confirm(gesture.current?.index ?? selected)
      return
    }
    const next = keyboardStop(items, gesture.current?.index ?? selected, key)
    if (next !== null) show(next, null)
  }

  if (items.length < 2) return null
  // Both sets of dots stay fixed. The moving fill reveals the light dots only as it passes them.
  const dots = <span className="dsmp-dots">
    {items.map((item, i) => <span key={i} className="dsmp-stop" data-unavailable={item.disabled || undefined}
      style={{ left: position(i) }} />)}
  </span>
  return <div ref={slider} className="dsmp-slider" role="slider" tabIndex={locked ? -1 : 0}
    aria-label={label} aria-disabled={locked} aria-valuemin={0} aria-valuemax={items.length}
    aria-valuenow={index + 1} aria-valuetext={value} onKeyDown={keyDown}
    onBlur={cancel} onPointerDown={start} onPointerUp={release}
    onPointerMove={event => {
      if (!locked && gesture.current?.pointer === event.pointerId) {
        show(atPointer(event, gesture.current.index), event.pointerId)
      }
    }}
    onPointerCancel={event => { if (gesture.current?.pointer === event.pointerId) cancel() }}
    onLostPointerCapture={event => { if (gesture.current?.pointer === event.pointerId) cancel() }}>
    <style>{STYLE}</style>
    <span className="dsmp-track" aria-hidden="true">
      <span className="dsmp-stops" ref={stops}>
        {dots}
        {index >= 0 && <span className="dsmp-fill" style={{ width: `calc(${position(index)} + 15px)` }}>
          <span className="dsmp-covered">{dots}</span>
          <span className="dsmp-thumb" />
        </span>}
      </span>
    </span>
  </div>
}

const STYLE = `
.dsmp-slider { flex: none; --move: 135ms cubic-bezier(.2,.72,.28,1); display: flex; height: 40px; align-items: center;
  border-radius: 999px; corner-shape: round; touch-action: none; user-select: none; cursor: pointer; }
.dsmp-slider[aria-disabled=true] { cursor: default; }
.dsmp-compact[aria-busy=false] .dsmp-slider[aria-disabled=true] { opacity: .65; }
.dsmp-compact[aria-busy=true] .dsmp-slider { cursor: progress; }
.dsmp-slider:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-label-primary)); outline-offset: -2px; }
.dsmp-track { width: 100%; height: 26px; position: relative; border-radius: 999px; corner-shape: round; pointer-events: none;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, var(--dsw-alias-bg-layer-2)); }
.dsmp-stops { position: absolute; inset: 0 15px; container-type: inline-size; }
.dsmp-dots { position: absolute; left: 0; width: 100cqw; height: 100%; }
.dsmp-fill { position: absolute; left: -15px; height: 100%; transition: width var(--move); }
.dsmp-covered { position: absolute; inset: 0; overflow: hidden; border-radius: 13px 0 0 13px; corner-shape: round;
  background: var(--dsmp-accent); }
.dsmp-covered .dsmp-dots { left: 15px; }
/* Like the native switch, opt out of DSH's global superellipse on each circular element. */
.dsmp-stop, .dsmp-thumb { position: absolute; top: 50%; transform: translate(-50%,-50%); border-radius: 50%; corner-shape: round; }
.dsmp-stop { width: 4px; height: 4px; background: var(--dsw-alias-label-primary); opacity: .3; }
.dsmp-covered .dsmp-stop { background: var(--dsw-alias-label-on-color); opacity: .45; }
.dsmp-stop[data-unavailable] { width: 7px; height: 7px; box-sizing: border-box; border: 1px solid var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-overlay); opacity: 1; }
.dsmp-thumb { left: 100%; width: 30px; height: 30px; background: var(--dsw-alias-label-on-color);
  box-shadow: 0 0 0 .5px var(--dsw-alias-border-l2), 0 1px 3px var(--dsw-alias-border-l1); }
@media (prefers-reduced-motion: reduce) { .dsmp-slider { --move: 0s; } }
`
