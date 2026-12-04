// Small things remembered between visits: the last setup and solo best scores.
// Every read is validated, and storage being unavailable is never an error.

export interface SavedSetup {
  playerCount: number;
  playerNames: string[];
  level: number;
  theme: string;
}

export interface BestRecord {
  time: number; // seconds
  moves: number;
}

export interface RecordOutcome {
  /** The record before this game, or null on the first finished game. */
  previous: BestRecord | null;
  best: BestRecord;
  newBestTime: boolean;
  newBestMoves: boolean;
}

const SETUP_KEY = 'memory_card_setup';
const BEST_KEY = 'memory_card_best';

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or storage full: the game still works, it just forgets
  }
}

export function loadSetup(validLevels: number[], validThemes: string[]): SavedSetup | null {
  const data = readJson(SETUP_KEY) as Partial<SavedSetup> | null;
  if (!data || typeof data !== 'object') return null;
  const { playerCount, playerNames, level, theme } = data;
  if (typeof playerCount !== 'number' || !Number.isInteger(playerCount) || playerCount < 1 || playerCount > 4) return null;
  if (typeof level !== 'number' || !validLevels.includes(level)) return null;
  if (typeof theme !== 'string' || !validThemes.includes(theme)) return null;
  if (!Array.isArray(playerNames)) return null;
  const names = Array.from({ length: playerCount }, (_, i) => {
    const name = playerNames[i];
    return typeof name === 'string' && name.trim() ? name.slice(0, 15) : `Player ${i + 1}`;
  });
  return { playerCount, playerNames: names, level, theme };
}

export function saveSetup(setup: SavedSetup): void {
  writeJson(SETUP_KEY, setup);
}

function isRecord(value: unknown): value is BestRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as BestRecord;
  return Number.isFinite(r.time) && Number.isFinite(r.moves) && r.time >= 0 && r.moves > 0;
}

function readAllBest(): Record<string, BestRecord> {
  const data = readJson(BEST_KEY);
  return data && typeof data === 'object' ? (data as Record<string, BestRecord>) : {};
}

/** Solo best for one board: a picture set at a card count. */
export function getBest(theme: string, cardCount: number): BestRecord | null {
  const record = readAllBest()[`${theme}-${cardCount}`];
  return isRecord(record) ? record : null;
}

/** Best time and fewest moves are kept separately; either can come from any game. */
export function recordResult(theme: string, cardCount: number, time: number, moves: number): RecordOutcome {
  const all = readAllBest();
  const key = `${theme}-${cardCount}`;
  const previous = isRecord(all[key]) ? all[key] : null;
  const best: BestRecord = previous
    ? { time: Math.min(previous.time, time), moves: Math.min(previous.moves, moves) }
    : { time, moves };
  all[key] = best;
  writeJson(BEST_KEY, all);
  return {
    previous,
    best,
    newBestTime: previous !== null && time < previous.time,
    newBestMoves: previous !== null && moves < previous.moves,
  };
}
