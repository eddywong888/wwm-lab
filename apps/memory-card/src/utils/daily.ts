// The daily board: one fixed deal per calendar day, the same for everyone,
// and the first finished game of the day is the result that counts.
import type { GameTheme } from '../App';
import { readJson, writeJson } from './storage';
import { formatTime } from './format';

export interface DailyResult {
  time: number; // seconds
  moves: number;
  stars: 1 | 2 | 3;
}

/** Always 24 cards, so one day's result compares with the next. */
export const DAILY_PAIRS = 12;

// Sets that are the same for every player (no personal photos)
const DAILY_THEMES: GameTheme[] = ['emojis', 'flags', 'food', 'places', 'vehicles', 'faces', 'numbers', 'asia', 'letters'];

const DAILY_KEY = 'memory_card_daily';
const KEEP_DAYS = 60;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The player's own calendar day, as YYYY-MM-DD: the board changes at their midnight. */
export function todayKey(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

function parts(dateKey: string): [number, number, number] {
  const [y, m, d] = dateKey.split('-').map(Number);
  return [y, m, d];
}

/** Whole days since 1970 for a calendar date, whatever the time zone. */
function dayNumber(dateKey: string): number {
  const [y, m, d] = parts(dateKey);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

function keyOfDay(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

/** The sets take turns, so two days running never share one. */
export function dailyTheme(dateKey: string): GameTheme {
  return DAILY_THEMES[dayNumber(dateKey) % DAILY_THEMES.length];
}

/** A repeatable stream of numbers in [0, 1) for one date (mulberry32). */
export function dailyRandom(dateKey: string): () => number {
  let seed = 2166136261;
  for (const ch of `memory-card:${dateKey}`) {
    seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  }
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dayOfMonth(dateKey: string): number {
  return parts(dateKey)[2];
}

export function monthName(dateKey: string): string {
  return MONTHS[parts(dateKey)[1] - 1];
}

/** "Sat 5 Dec" */
export function formatDay(dateKey: string): string {
  const weekday = WEEKDAYS[new Date(dayNumber(dateKey) * 86_400_000).getUTCDay()];
  return `${weekday} ${dayOfMonth(dateKey)} ${monthName(dateKey)}`;
}

function isResult(value: unknown): value is DailyResult {
  if (!value || typeof value !== 'object') return false;
  const r = value as DailyResult;
  return Number.isFinite(r.time) && r.time >= 0 && Number.isFinite(r.moves) && r.moves > 0 && [1, 2, 3].includes(r.stars);
}

// Kept in memory too, so today's result holds for this visit when storage is blocked
let cache: Record<string, DailyResult> = {};

function readAll(): Record<string, DailyResult> {
  const data = readJson(DAILY_KEY);
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const merged: Record<string, DailyResult> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && isResult(value)) merged[key] = value;
    }
    // The first result of a day stands, wherever it was recorded
    cache = { ...merged, ...cache };
  }
  return cache;
}

export function getDaily(dateKey: string): DailyResult | null {
  return readAll()[dateKey] ?? null;
}

/**
 * Files a finished daily game. Only the first one of the day is kept;
 * later games that day are practice. Returns what stands for the day.
 */
export function recordDaily(dateKey: string, result: DailyResult): { first: boolean; kept: DailyResult } {
  const all = readAll();
  const existing = all[dateKey];
  if (existing) return { first: false, kept: existing };
  const oldest = dayNumber(dateKey) - KEEP_DAYS;
  const next: Record<string, DailyResult> = { [dateKey]: result };
  for (const [key, value] of Object.entries(all)) {
    if (dayNumber(key) >= oldest) next[key] = value;
  }
  cache = next;
  writeJson(DAILY_KEY, next);
  return { first: true, kept: result };
}

/** Days in a row with a finished daily board, counting back from today (or from yesterday, before today's game). */
export function dailyStreak(dateKey: string): number {
  const all = readAll();
  let day = dayNumber(dateKey);
  if (!all[keyOfDay(day)]) day -= 1;
  let streak = 0;
  while (all[keyOfDay(day)]) {
    streak += 1;
    day -= 1;
  }
  return streak;
}

/** The result as a few lines of plain text, for pasting into a chat. */
export function shareText(dateKey: string, setLabel: string, result: DailyResult, streak: number, link: string): string {
  const stars = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
  const lines = [
    `Memory Card Match, daily board ${dayOfMonth(dateKey)} ${monthName(dateKey)} ${parts(dateKey)[0]}`,
    `${setLabel}, ${DAILY_PAIRS * 2} cards`,
    `${stars} ${formatTime(result.time)}, ${result.moves} moves`,
  ];
  if (streak > 1) lines.push(`${streak} days in a row`);
  lines.push(link);
  return lines.join('\n');
}

/** Copies text to the clipboard; false when the browser will not allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and pages without clipboard permission
    try {
      const box = document.createElement('textarea');
      box.value = text;
      box.setAttribute('readonly', '');
      box.style.position = 'fixed';
      box.style.opacity = '0';
      document.body.appendChild(box);
      box.select();
      const ok = document.execCommand('copy');
      box.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
