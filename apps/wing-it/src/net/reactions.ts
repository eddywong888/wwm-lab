/** Quick reactions: one emoji shown over a player's seat for a moment. Not part of the game state. */
export const REACTIONS = ['👍', '😂', '😮', '😭', '😡', '🎉'] as const

export interface Reaction {
  /** Unique per reaction so the UI can replay the pop when the same player reacts again. */
  id: number
  playerId: string
  emoji: string
}

const SHOW_MS = 2600
let nextId = 1

export function isReaction(x: unknown): x is string {
  return typeof x === 'string' && (REACTIONS as readonly string[]).includes(x)
}

/** The reactions currently on screen. Each one removes itself after a moment. */
export class ReactionFeed {
  private items: Reaction[] = []
  private readonly timers = new Set<ReturnType<typeof setTimeout>>()
  private readonly onChange: () => void

  constructor(onChange: () => void) {
    this.onChange = onChange
  }

  get list(): Reaction[] {
    return this.items
  }

  add(playerId: string, emoji: string): void {
    const item: Reaction = { id: nextId++, playerId, emoji }
    // One per player: a new reaction replaces that player's previous one.
    this.items = [...this.items.filter((r) => r.playerId !== playerId), item]
    const timer = setTimeout(() => {
      this.timers.delete(timer)
      if (!this.items.includes(item)) return
      this.items = this.items.filter((r) => r !== item)
      this.onChange()
    }, SHOW_MS)
    this.timers.add(timer)
    this.onChange()
  }

  clear(): void {
    for (const t of this.timers) clearTimeout(t)
    this.timers.clear()
    this.items = []
  }
}
