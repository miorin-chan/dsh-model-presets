type Pointer = Pick<PointerEvent, 'clientX' | 'clientY'>
type Bounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>

/** Ignore taps and horizontal jitter before enabling any edge scrolling. */
export function dragIntent(startY: number, lifted: boolean, event: Pointer, bounds: Bounds) {
  if (event.clientX < bounds.left || event.clientX > bounds.right
    || event.clientY < bounds.top || event.clientY > bounds.bottom) return 'outside'
  return lifted || Math.abs(event.clientY - startY) >= 5 ? 'move' : 'wait'
}

/** Row heights stay in original order until the drop is saved. */
export function dragPlacement(heights: readonly number[], from: number, distance: number) {
  const step = distance < 0 ? -1 : 1
  let to = from
  let travel = 0
  for (let i = from + step; i >= 0 && i < heights.length; i += step) {
    if (Math.abs(distance) < travel + heights[i] / 2) break
    travel += heights[i]
    to = i
  }
  const limit = heights.slice(0, from).reduce((sum, height) => sum + height, 0)
  const end = heights.slice(from + 1).reduce((sum, height) => sum + height, 0)
  return { from, to, offset: Math.max(-limit, Math.min(end, distance)), snap: step * travel, height: heights[from] }
}

export function rowOffset({ from, to, offset, height }: ReturnType<typeof dragPlacement>, index: number) {
  if (index === from) return offset
  if (index > from && index <= to) return -height
  if (index < from && index >= to) return height
  return 0
}
