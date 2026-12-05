import type { Flight } from './flight.ts'

/**
 * Makes a tap anywhere, a click, or Space / Up / W flap the bird. Taps on buttons and other
 * controls are left alone. A finger kept down is passed on too, for the bird that dives. Returns a function that removes the listeners.
 */
export function bindFlap(flight: Flight): () => void {
  const onControl = (target: EventTarget | null): boolean => target instanceof Element && target.closest('button, a, input, dialog, [data-noflap]') !== null
  const down = (e: PointerEvent) => {
    if (e.button > 0 || onControl(e.target)) return
    flight.flap()
    flight.hold(true)
  }
  const up = () => flight.hold(false)
  const key = (e: KeyboardEvent) => {
    if (e.repeat || (e.key !== ' ' && e.key !== 'ArrowUp' && e.key !== 'w' && e.key !== 'W')) return
    if (onControl(document.activeElement)) return
    e.preventDefault()
    flight.flap()
    flight.hold(true)
  }
  window.addEventListener('pointerdown', down)
  window.addEventListener('keydown', key)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', up)
  return () => {
    window.removeEventListener('pointerdown', down)
    window.removeEventListener('keydown', key)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    window.removeEventListener('keyup', up)
    window.removeEventListener('blur', up)
  }
}
