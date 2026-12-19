import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { dragIntent, dragPlacement } from './reorder.js'

export type Move = (from: number, to: number, revision: number) => Promise<void>

interface Gesture {
  grip: HTMLElement
  pointer: number
  from: number
  revision: number
  heights: number[]
  scroll: HTMLElement
  origin: number
  startY: number
  y: number
  lifted: boolean
  frame?: number
}

function placement(drag: Gesture) {
  return dragPlacement(drag.heights, drag.from, drag.y + drag.scroll.scrollTop - drag.origin)
}

export function usePresetDrag(enabled: boolean, revision: number, move: Move) {
  const active = useRef<Gesture | null>(null)
  const [preview, setPreview] = useState<ReturnType<typeof dragPlacement> & { revision: number }>()

  function release() {
    const drag = active.current
    if (!drag) return
    active.current = null
    if (drag.frame !== undefined) cancelAnimationFrame(drag.frame)
    if (drag.grip.hasPointerCapture(drag.pointer)) drag.grip.releasePointerCapture(drag.pointer)
  }

  function cancel() {
    if (!active.current) return false
    release()
    setPreview(undefined)
    return true
  }

  useLayoutEffect(() => { cancel() }, [enabled, revision])
  useLayoutEffect(() => {
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      release()
    }
  }, [])

  // Keep the grip under a stationary pointer as a long list scrolls past it.
  function update(drag: Gesture) {
    drag.frame = undefined
    const { scroll, y } = drag
    const { top, bottom } = scroll.getBoundingClientRect()
    const edge = Math.min(36, (bottom - top) / 4)
    const delta = Math.min(0, y - top - edge) + Math.max(0, y - bottom + edge)
    const before = scroll.scrollTop
    if (delta) scroll.scrollTop += Math.sign(delta) * Math.min(12, Math.ceil(Math.abs(delta) / 3))
    if (before !== scroll.scrollTop) drag.frame = requestAnimationFrame(() => update(drag))
    setPreview({ ...placement(drag), revision: drag.revision })
  }

  function start(event: PointerEvent<HTMLElement>, from: number) {
    if (!enabled || active.current || !event.isPrimary || event.button !== 0) return
    const grip = event.currentTarget
    const list = grip.closest('.dsmp-rows')
    const scroll = list?.closest<HTMLElement>('.dsmp-body')
    if (!list || !scroll) return
    const heights = Array.from(list.querySelectorAll('.dsmp-row'), row => row.getBoundingClientRect().height)
    event.preventDefault()
    grip.focus({ preventScroll: true })
    grip.setPointerCapture(event.pointerId)
    active.current = { grip, from, heights, revision, scroll, pointer: event.pointerId, lifted: false,
      origin: event.clientY + scroll.scrollTop, startY: event.clientY, y: event.clientY }
  }

  function track(event: PointerEvent) {
    const drag = active.current
    if (!drag || drag.pointer !== event.pointerId) return
    const intent = dragIntent(drag.startY, drag.lifted, event, drag.scroll.getBoundingClientRect())
    if (intent === 'wait') return
    if (intent === 'outside') {
      if (drag.frame !== undefined) cancelAnimationFrame(drag.frame)
      drag.frame = undefined
      setPreview(undefined)
      return
    }
    drag.lifted = true
    drag.y = event.clientY
    if (drag.frame === undefined) drag.frame = requestAnimationFrame(() => update(drag))
  }

  async function drop(event: PointerEvent) {
    const drag = active.current
    if (!drag || drag.pointer !== event.pointerId) return
    if (!enabled || drag.revision !== revision || !drag.lifted
      || dragIntent(drag.startY, drag.lifted, event, drag.scroll.getBoundingClientRect()) !== 'move') return cancel()
    drag.y = event.clientY
    const result = placement(drag)
    release()
    if (result.from === result.to) return setPreview(undefined)
    // Hold the target order until the settings form acknowledges or rejects the write.
    setPreview({ ...result, offset: result.snap, revision })
    try { await move(result.from, result.to, drag.revision) } finally { setPreview(undefined) }
  }

  return { preview: preview?.revision === revision ? preview : undefined, start, track, drop, cancel }
}
