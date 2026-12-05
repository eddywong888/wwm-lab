import type { Flight } from './flight.ts'

/**
 * Makes a tap anywhere, a click, or Space / Up / W flap the bird. Taps on buttons and other
 * controls are left alone. A finger kept down is passed on too, for the bird that dives. Returns a function that removes the listeners.
 */
export function bindFlap(flight: Flight): () => void {
  const onControl = (target: EventTarget | null): boolean => target instanceof Element && target.closest('button, a, input, dialog, [data-noflap]') !== null
  const held = new Set<string>()
  const down = (e: PointerEvent) => {
    if (e.button > 0 || onControl(e.target)) return
    flight.flap()
    held.add('p' + e.pointerId)
    flight.hold(true)
  }
  // The hold lasts until every finger and key that started it is up again.
  const release = (what: string) => {
    if (held.delete(what) && held.size === 0) flight.hold(false)
  }
  const up = (e: PointerEvent) => release('p' + e.pointerId)
  const keyUp = (e: KeyboardEvent) => release('k' + e.key.toLowerCase())
  const drop = () => {
    held.clear()
    flight.hold(false)
  }
  const key = (e: KeyboardEvent) => {
    if (e.repeat || (e.key !== ' ' && e.key !== 'ArrowUp' && e.key !== 'w' && e.key !== 'W')) return
    if (onControl(document.activeElement)) return
    e.preventDefault()
    flight.flap()
    held.add('k' + e.key.toLowerCase())
    flight.hold(true)
  }
  window.addEventListener('pointerdown', down)
  window.addEventListener('keydown', key)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
  window.addEventListener('keyup', keyUp)
  window.addEventListener('blur', drop)
  return () => {
    window.removeEventListener('pointerdown', down)
    window.removeEventListener('keydown', key)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    window.removeEventListener('keyup', keyUp)
    window.removeEventListener('blur', drop)
    drop()
  }
}
