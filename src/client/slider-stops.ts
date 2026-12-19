/** Positions are measured between the first and last dot centres, excluding the thumb radii. */
export function pointerStop(offset: number, width: number, count: number, previous?: number): number {
  if (count < 2 || width <= 0) return -1
  const step = width / (count - 1)
  // A small dead band on either side of each midpoint keeps a trembling pointer on its current stop.
  const threshold = step / 2 + Math.min(3, step * .1)
  if (previous !== undefined && Math.abs(offset - previous * step) < threshold) return previous
  return Math.round(Math.min(width, Math.max(0, offset)) / step)
}

export function keyboardStop(items: readonly { disabled: boolean }[], index: number, key: string): number | null {
  let direction: number
  switch (key) {
    case 'Home': index = -1; direction = 1; break
    case 'End': index = items.length; direction = -1; break
    case 'ArrowRight': case 'ArrowUp': direction = 1; break
    case 'ArrowLeft': case 'ArrowDown': direction = -1; break
    default: return null
  }
  if (index < 0 && direction < 0) index = items.length
  do { index += direction } while (items[index]?.disabled)
  return items[index] ? index : null
}
