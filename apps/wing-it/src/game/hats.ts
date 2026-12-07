/**
 * Hats a bird can wear. They change nothing about how it flies: each is earned by practising on
 * days in a row, and once earned it is kept. Number 0 is no hat.
 */
export interface Hat {
  name: string
  /** The longest run of practice days needed to earn it. */
  need: number
}

export const HATS: Hat[] = [
  { name: 'No hat', need: 0 },
  { name: 'Leaf', need: 1 },
  { name: 'Hibiscus', need: 2 },
  { name: 'Straw hat', need: 3 },
  { name: 'Party hat', need: 5 },
  { name: 'Scholar cap', need: 7 },
  { name: 'Crown', need: 10 },
]

export function isHat(x: unknown): x is number {
  return typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < HATS.length
}

/** What it takes to earn a hat, in a few words. */
export function hatNeed(hat: number): string {
  const need = HATS[hat]?.need ?? 0
  return need <= 1 ? 'Finish a practice' : `${need} days in a row`
}
