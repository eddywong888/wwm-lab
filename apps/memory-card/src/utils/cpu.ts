// Computer opponent. It plays by the same rules as a person and only knows
// what it has "remembered": each card it sees sticks with a chance set by level.

export type CpuMemory = Map<number, string>; // board position -> pair key

/** Chance that a seen card is remembered: during the opening peek, and during play. */
export const CPU_RECALL = {
  easy: { peek: 0.05, play: 0.4 },
  normal: { peek: 0.2, play: 0.7 },
  hard: { peek: 0.45, play: 0.95 },
} as const;

export function observe(memory: CpuMemory, index: number, pairKey: string, chance: number): void {
  if (Math.random() < chance) memory.set(index, pairKey);
}

function pickRandom(list: number[]): number {
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * The next card for the computer to turn, or -1 if none is left.
 * `flipped` holds the card it has already turned this move (none or one).
 */
export function chooseCard(memory: CpuMemory, deckKeys: string[], matchedKeys: string[], flipped: number[]): number {
  const open = deckKeys.map((_, i) => i).filter((i) => !matchedKeys.includes(deckKeys[i]) && !flipped.includes(i));
  if (open.length === 0) return -1;

  const known = open.filter((i) => memory.has(i));
  const unknown = open.filter((i) => !memory.has(i));

  if (flipped.length === 0) {
    // A pair it remembers in full: take it
    const firstOfPair = known.find((i) => known.some((j) => j !== i && memory.get(j) === memory.get(i)));
    if (firstOfPair !== undefined) return firstOfPair;
    // Otherwise learn something new
    return pickRandom(unknown.length > 0 ? unknown : open);
  }

  // Second card: it can see the first, so it needs no memory of that one
  const wanted = deckKeys[flipped[0]];
  const partner = known.find((i) => memory.get(i) === wanted);
  if (partner !== undefined) return partner;
  // Remembered cards are known not to match, so guess among the rest
  return pickRandom(unknown.length > 0 ? unknown : open);
}
