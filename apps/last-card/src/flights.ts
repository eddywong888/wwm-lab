import type { Card as CardData } from './game/types.ts'

/** How far the table leans away from you, in degrees. The stylesheet reads the same number. */
export const TILT_X = 42

/** Where a flying card is and how it lies. x and y are its centre, measured from the table's corner. */
export interface Pose {
  x: number
  y: number
  scale: number
  /** Lean back, as on the table (degrees). */
  rx: number
  /** Turn on the table or in the hand (degrees). */
  rz: number
  /** Face down. */
  back: boolean
  alpha: number
}

export interface Flight {
  id: number
  /** The face to show, or null for a card nobody may see. */
  card: CardData | null
  from: Pose
  to: Pose
  /** Width of the card before scaling, in px. */
  w: number
  delay: number
  duration: number
  /** How high it rises on the way, in px. */
  lift: number
  /** The real card this one stands in for; hidden until the flight lands. */
  hide: HTMLElement | null
}

export type NewFlight = Omit<Flight, 'id'>

/** The cards in the air right now. Kept outside React state so a layout effect can add to it. */
export class FlightStore {
  private list: Flight[] = []
  private subs = new Set<() => void>()
  private next = 1

  subscribe = (fn: () => void): (() => void) => {
    this.subs.add(fn)
    return () => this.subs.delete(fn)
  }
  get = (): Flight[] => this.list

  add(flights: NewFlight[]): void {
    if (flights.length === 0) return
    this.list = [...this.list, ...flights.map((f) => ({ ...f, id: this.next++ }))]
    this.emit()
  }
  remove = (id: number): void => {
    this.list = this.list.filter((f) => f.id !== id)
    this.emit()
  }
  private emit(): void {
    for (const fn of this.subs) fn()
  }
}

/** People who ask their device for less motion get a still table. */
export function motionOk(): boolean {
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return true
  }
}

/** The centre of an element, measured from the corner of `root`. */
export function centre(el: Element, root: Element): { x: number; y: number; w: number } {
  const r = el.getBoundingClientRect()
  const o = root.getBoundingClientRect()
  return { x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top, w: r.width }
}
