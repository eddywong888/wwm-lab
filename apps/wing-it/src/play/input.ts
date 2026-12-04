import type { Flight } from './flight.ts'

/**
 * Makes a tap anywhere, a click, or Space / Up / W flap the bird. Taps on buttons and other
 * controls are left alone. Returns a function that removes the listeners.
 */
export function bindFlap(flight: Flight): () => void {
  const onControl = (target: EventTarget | null): boolean => target instanceof Element && target.closest('button, a, input, dialog, [data-noflap]') !== null
  const down = (e: PointerEvent) => {
    if (e.button > 0 || onControl(e.target)) return
    flight.flap()
  }
  const key = (e: KeyboardEvent) => {
    if (e.repeat || (e.key !== ' ' && e.key !== 'ArrowUp' && e.key !== 'w' && e.key !== 'W')) return
    if (onControl(document.activeElement)) return
    e.preventDefault()
    flight.flap()
  }
  window.addEventListener('pointerdown', down)
  window.addEventListener('keydown', key)
  return () => {
    window.removeEventListener('pointerdown', down)
    window.removeEventListener('keydown', key)
  }
}
