// Small things remembered between visits: the last setup and solo best scores.
// Every read is validated, and storage being unavailable is never an error.

export interface SavedSetup {
  playerCount: number;
  playerNames: string[];
  level: number;
  theme: string;
  soloMode: string;
  cpuLevel: string;
  matchStyle: string;
  nameLang: string;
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

export function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or storage full: the game still works, it just forgets
  }
}

const SOLO_MODES = ['free', 'timed', 'moves', 'cpu'];
const CPU_LEVELS = ['easy', 'normal', 'hard'];
const MATCH_STYLES = ['same', 'name', 'alt'];
const NAME_LANGS = ['en', 'ms', 'zh'];

function oneOf(value: unknown, allowed: string[], fallback: string): string {
  return typeof value === 'string' && allowed.includes(value) ? value : fallback;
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
  return {
    playerCount,
    playerNames: names,
    level,
    theme,
    // Added later: older saves do not have these
    soloMode: oneOf(data.soloMode, SOLO_MODES, 'free'),
    cpuLevel: oneOf(data.cpuLevel, CPU_LEVELS, 'normal'),
    matchStyle: oneOf(data.matchStyle, MATCH_STYLES, 'same'),
    nameLang: oneOf(data.nameLang, NAME_LANGS, 'en'),
  };
}

export function saveSetup(setup: SavedSetup): void {
  writeJson(SETUP_KEY, setup);
}

function isRecord(value: unknown): value is BestRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as BestRecord;
  return Number.isFinite(r.time) && Number.isFinite(r.moves) && r.time >= 0 && r.moves > 0;
}

// Kept in memory as well, so records still work for this visit when storage is blocked
let bestCache: Record<string, BestRecord> = {};

// Storage is read every time (another tab may have written to it). For each
// board the better of the two copies is kept, so a record set this visit
// survives even when storage could not be written.
function readAllBest(): Record<string, BestRecord> {
  const data = readJson(BEST_KEY);
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const merged = { ...bestCache };
    for (const [key, stored] of Object.entries(data as Record<string, unknown>)) {
      if (!isRecord(stored)) continue;
      const mine = merged[key];
      merged[key] = isRecord(mine)
        ? { time: Math.min(mine.time, stored.time), moves: Math.min(mine.moves, stored.moves) }
        : stored;
    }
    bestCache = merged;
  }
  return bestCache;
}

/** Board key for solo records: picture-to-name and picture-to-fact are different, harder games. */
export function recordKey(theme: string, matchStyle: string): string {
  return matchStyle === 'name' || matchStyle === 'alt' ? `${theme}+${matchStyle}` : theme;
}

/** Solo best for one board: a picture set at a card count. */
export function getBest(theme: string, cardCount: number): BestRecord | null {
  const record = readAllBest()[`${theme}-${cardCount}`];
  return isRecord(record) ? record : null;
}

/** Best time and fewest moves are kept separately; either can come from any game. */
export function recordResult(theme: string, cardCount: number, time: number, moves: number): RecordOutcome {
  const all = { ...readAllBest() };
  const key = `${theme}-${cardCount}`;
  const previous = isRecord(all[key]) ? all[key] : null;
  const best: BestRecord = previous
    ? { time: Math.min(previous.time, time), moves: Math.min(previous.moves, moves) }
    : { time, moves };
  all[key] = best;
  bestCache = all;
  writeJson(BEST_KEY, all);
  return {
    previous,
    best,
    newBestTime: previous !== null && time < previous.time,
    newBestMoves: previous !== null && moves < previous.moves,
  };
}
