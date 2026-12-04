// Solo challenge limits, from the number of pairs on the board.

/** Beat the clock: 8 seconds per pair. */
export function timeLimitFor(pairs: number): number {
  return pairs * 8;
}

/** Move limit: two moves per pair, the same bar as a two-star game. */
export function moveLimitFor(pairs: number): number {
  return pairs * 2;
}
