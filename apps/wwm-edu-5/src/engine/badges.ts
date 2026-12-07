// Phase 4 — badges & rewards.
//
// KEY DESIGN DECISION: badges are DERIVED, never persisted. computeBadges()
// is a pure function of the existing EduState (perTopic + dailyResults) —
// there is no `unlockedBadgeIds` field anywhere, no migration to write, and
// nothing that can drift out of sync with the underlying stats. Because
// badges are recomputed from data that already syncs (src/store/sync.ts's
// mergeEduState merges perTopic + dailyResults), badges sync across devices
// for free. If you're tempted to persist "which badges are unlocked", stop —
// that reintroduces exactly the drift/migration risk this design avoids.
//
// No React imports here — this module must stay pure/testable from a plain
// Node script (see scripts/check-generators.ts).

import type { Bilingual, IconName } from './types';
import type { EduState } from '../store/local';
import { MATH_GENERATORS } from './math';
import { CHINESE_TOPICS, ENGLISH_TOPICS } from './english';
import { MIXED_TOPIC_ID, MATH_MIXED_TOPIC_ID, ENGLISH_MIXED_TOPIC_ID, CHINESE_MIXED_TOPIC_ID, DAILY_TOPIC_ID, REVIEW_TOPIC_ID, QUESTIONS_PER_SESSION } from './session';

export type BadgeTier = 'bronze' | 'silver' | 'gold';

export interface BadgeDef {
  id: string;
  icon: IconName;
  name: Bilingual;
  /** Describes what earns the NEXT tier, phrased for a 10-year-old. */
  description: Bilingual;
  /** Ascending thresholds. */
  tiers: { tier: BadgeTier; threshold: number }[];
  /** Current raw progress value, compared against `tiers[].threshold`. */
  progress: (state: EduState) => number;
}

export interface EarnedBadge {
  def: BadgeDef;
  tier: BadgeTier | null;
  value: number;
  next: number | null;
}

/** Pseudo-topic ids that never count as a "real" topic for badge purposes. */
const PSEUDO_TOPIC_IDS = new Set<string>([MIXED_TOPIC_ID, MATH_MIXED_TOPIC_ID, ENGLISH_MIXED_TOPIC_ID, CHINESE_MIXED_TOPIC_ID, DAILY_TOPIC_ID, REVIEW_TOPIC_ID]);

function realTopicEntries(state: EduState) {
  return Object.entries(state.perTopic).filter(([id]) => !PSEUDO_TOPIC_IDS.has(id));
}

/** Daily pages finished. Each subject has its own page, so one day can hold up to three. */
function countDailyResults(state: EduState): number {
  return Object.keys(state.dailyResults ?? {}).length;
}

/** Days with at least one daily page finished. */
function countDailyDays(state: EduState): number {
  return new Set(Object.values(state.dailyResults ?? {}).map((d) => d.date)).size;
}

function countPerfectDays(state: EduState): number {
  return new Set(Object.values(state.dailyResults ?? {}).filter((d) => d.score >= QUESTIONS_PER_SESSION).map((d) => d.date)).size;
}

// Daily Challenge results live ONLY in state.dailyResults — App.tsx's
// finishExercise calls recordDailyResult() instead of recordSession(), so
// daily answers never land in perTopic. Every "overall" metric below must
// therefore fold the dailies in explicitly, or a kid who mainly plays the
// Daily Challenge would never advance the aggregate badges. dailyResults
// stores the BEST result per date, so one day contributes one session's
// worth of questions.
function totalAttempts(state: EduState): number {
  const topics = realTopicEntries(state).reduce((sum, [, p]) => sum + p.attempts, 0);
  return topics + countDailyResults(state) * QUESTIONS_PER_SESSION;
}

function totalCorrect(state: EduState): number {
  const topics = realTopicEntries(state).reduce((sum, [, p]) => sum + p.correct, 0);
  const daily = Object.values(state.dailyResults ?? {}).reduce((sum, d) => sum + d.score, 0);
  return topics + daily;
}

function bestStreakAnywhere(state: EduState): number {
  const topics = realTopicEntries(state).reduce((max, [, p]) => Math.max(max, p.bestStreak), 0);
  const daily = Object.values(state.dailyResults ?? {}).reduce((max, d) => Math.max(max, d.bestStreak), 0);
  return Math.max(topics, daily);
}

export const BADGE_DEFS: BadgeDef[] = [
  {
    id: 'topic-master',
    icon: 'medal',
    name: { en: 'Topic master', zh: '主题达人' },
    description: {
      en: 'Topics where you have earned all three ticks.',
      zh: '已经拿到三个勾的主题数目。',
    },
    tiers: [
      { tier: 'bronze', threshold: 3 },
      { tier: 'silver', threshold: 8 },
      { tier: 'gold', threshold: 14 },
    ],
    progress: (state) => realTopicEntries(state).filter(([, p]) => p.stars === 3).length,
  },
  {
    id: 'streak-hero',
    icon: 'flame',
    name: { en: 'Long run', zh: '连对高手' },
    description: {
      en: 'Your longest run of correct answers in a row.',
      zh: '连续答对的最高题数。',
    },
    tiers: [
      { tier: 'bronze', threshold: 5 },
      { tier: 'silver', threshold: 8 },
      { tier: 'gold', threshold: 10 },
    ],
    progress: bestStreakAnywhere,
  },
  {
    id: 'daily-regular',
    icon: 'calendar',
    name: { en: 'Daily regular', zh: '每日常客' },
    description: {
      en: "Days on which you finished Today's page.",
      zh: '完成今日一页的天数。',
    },
    tiers: [
      { tier: 'bronze', threshold: 3 },
      { tier: 'silver', threshold: 7 },
      { tier: 'gold', threshold: 30 },
    ],
    progress: countDailyDays,
  },
  {
    id: 'daily-perfect',
    icon: 'star',
    name: { en: 'Perfect page', zh: '满分一页' },
    description: {
      en: "Days on which you scored 10/10 on Today's page.",
      zh: '今日一页拿到 10/10 的天数。',
    },
    tiers: [
      { tier: 'bronze', threshold: 1 },
      { tier: 'silver', threshold: 5 },
      { tier: 'gold', threshold: 15 },
    ],
    progress: countPerfectDays,
  },
  {
    id: 'question-crusher',
    icon: 'dumbbell',
    name: { en: 'Hard worker', zh: '勤学好问' },
    description: {
      en: 'Questions you have answered in total.',
      zh: '累计回答的题目数量。',
    },
    tiers: [
      { tier: 'bronze', threshold: 100 },
      { tier: 'silver', threshold: 500 },
      { tier: 'gold', threshold: 2000 },
    ],
    progress: totalAttempts,
  },
  {
    id: 'sharp-shooter',
    icon: 'target',
    name: { en: 'Careful marker', zh: '细心小将' },
    description: {
      en: 'Your percentage of correct answers, counted after 100 questions.',
      zh: '答对题目的百分比，答满 100 题后开始计算。',
    },
    tiers: [
      { tier: 'bronze', threshold: 70 },
      { tier: 'silver', threshold: 85 },
      { tier: 'gold', threshold: 95 },
    ],
    progress: (state) => {
      const attempts = totalAttempts(state);
      if (attempts < 100) return 0;
      return (totalCorrect(state) / attempts) * 100;
    },
  },
  {
    id: 'math-explorer',
    icon: 'calculator',
    name: { en: 'Maths explorer', zh: '数学探索家' },
    description: {
      en: 'Maths topics you have tried at least once.',
      zh: '至少练习过一次的数学主题数目。',
    },
    tiers: [
      { tier: 'bronze', threshold: 3 },
      { tier: 'silver', threshold: 7 },
      { tier: 'gold', threshold: 10 },
    ],
    progress: (state) => {
      const mathIds = new Set(MATH_GENERATORS.map((g) => g.meta.id));
      return realTopicEntries(state).filter(([id, p]) => mathIds.has(id) && p.attempts > 0).length;
    },
  },
  {
    id: 'word-wizard',
    icon: 'book',
    name: { en: 'English explorer', zh: '英语探索家' },
    description: {
      en: 'English topics you have tried at least once.',
      zh: '至少练习过一次的英语主题数目。',
    },
    tiers: [
      { tier: 'bronze', threshold: 1 },
      { tier: 'silver', threshold: 2 },
      { tier: 'gold', threshold: 4 },
    ],
    progress: (state) => {
      const englishIds = new Set(ENGLISH_TOPICS.map((t) => t.id));
      return realTopicEntries(state).filter(([id, p]) => englishIds.has(id) && p.attempts > 0).length;
    },
  },
  {
    id: 'chinese-champion',
    icon: 'book-text',
    name: { en: 'Chinese explorer', zh: '华文探索家' },
    description: {
      en: 'Chinese topics you have tried at least once.',
      zh: '至少练习过一次的华文主题数目。',
    },
    tiers: [
      { tier: 'bronze', threshold: 1 },
      { tier: 'silver', threshold: 2 },
      { tier: 'gold', threshold: 4 },
    ],
    progress: (state) => {
      const chineseIds = new Set(CHINESE_TOPICS.map((t) => t.id));
      return realTopicEntries(state).filter(([id, p]) => chineseIds.has(id) && p.attempts > 0).length;
    },
  },
];

function tierForValue(def: BadgeDef, value: number): { tier: BadgeTier | null; next: number | null } {
  let tier: BadgeTier | null = null;
  for (const t of def.tiers) {
    if (value >= t.threshold) {
      tier = t.tier;
    }
  }
  const idx = tier ? def.tiers.findIndex((t) => t.tier === tier) : -1;
  const next = idx >= 0 && idx + 1 < def.tiers.length ? def.tiers[idx + 1].threshold : (tier ? null : def.tiers[0]?.threshold ?? null);
  return { tier, next };
}

export function computeBadges(state: EduState): EarnedBadge[] {
  return BADGE_DEFS.map((def) => {
    const value = def.progress(state);
    const { tier, next } = tierForValue(def, value);
    return { def, tier, value, next };
  });
}

const TIER_RANK: Record<BadgeTier, number> = { bronze: 1, silver: 2, gold: 3 };

function tierRank(tier: BadgeTier | null): number {
  return tier ? TIER_RANK[tier] : 0;
}

/** Badges whose tier strictly increased from `before` to `after` (including null -> bronze). */
export function newlyEarnedBadges(before: EarnedBadge[], after: EarnedBadge[]): EarnedBadge[] {
  const beforeById = new Map(before.map((b) => [b.def.id, b]));
  return after.filter((a) => {
    const b = beforeById.get(a.def.id);
    return tierRank(a.tier) > tierRank(b?.tier ?? null);
  });
}
