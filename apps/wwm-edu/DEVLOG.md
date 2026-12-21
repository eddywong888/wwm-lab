# wwm-edu — DEVLOG

Version log for the KSSR Standard 4 practice app. One entry per shipped release, newest first.
Version scheme: `0.<phase>.<patch>` until the full 4-phase plan is complete, then `1.0.0`.

---

## v1.7.0 — Home screen redesign: the reward chart (2026-12-21)

- Owner request (unslop pass): the home screen drops the purple gradient, page washes, floating
  loops and weight-800 type for warm card neutrals, dark ink and star yellow as the one accent.
- Shared tokens in `index.css` changed, so every screen follows the new palette. Only Home was
  redesigned; Results, Leaderboard, Assessment and the account modal still need their own pass.
- The daily ring is now three arcs, one per subject, filled when that subject's page is done today.
- Topic cards always show three star slots; "New topic" is now the slots' screen-reader label.
- New headline "Ten questions a day, Standard 4"; a larger owl drawn in code sits in the hero.
- Checked by type check, the check suite, the full root build and screenshots at 390, 820 and
  1440px (Chinese at 390px only).

## v1.6.5 — Daily Challenge card shows all three subjects (2026-12-07)

- The Daily Challenge card lists each subject with today's score, or a dash if it is not done yet.
- The leaderboard explains the scoring: one challenge per subject, up to 10 points each, 30 a day.
- Checked by type check, lint, the check suite and screenshots at 390px and 1100px in both languages.

## v1.6.4 — A Daily Challenge for each subject (2026-12-07)

- Owner request: the Daily Challenge is now one page per subject, 10 standard questions from the
  open subject only, instead of 4 maths, 3 English and 3 Chinese on one page.
- Results are saved per subject (`dailyResults` key `date:subject`); old results still load and count.
- Leaderboard: each subject's page scores up to 10, so a day can add up to 30 (`book` field on the
  POST; a request without it behaves as before). The day dots count dates, not pages.
- Badges: "Daily Regular" and the perfect-day badge still count days.
- The check suite now runs on fallback-01 through the Standard 5 app's tsx:
  `cd apps/wwm-edu && node --import ../wwm-edu-5/node_modules/tsx/dist/loader.mjs scripts/check-generators.ts`.
  It passes, and so do lint, type check and a headless browser run of the daily page in each subject.

## v1.6.3 — Mixed Practice stays in one subject (2026-12-06)

- Owner request: "Mixed Practice" now mixes the topics of the open subject only (10 maths, 10
  English or 10 Chinese questions) instead of 4 maths, 3 English and 3 Chinese.
- Sessions are saved under `math-mixed`, `english-mixed` or `chinese-mixed`
  (`mixedTopicFor(subject)` in `engine/session.ts`); the old `mixed` id still generates.
- The Daily Challenge still covers all three subjects by design.
- Verified by type check, lint and a headless browser run of one session per subject. The check
  suite was not run (no tsx on fallback-01).

## v1.6.2 — Weak-area practice stays in one subject (2026-12-06)

- Bug (owner report, first seen in the Standard 5 app): "Practice weak areas" drew from every
  subject, so an English review could switch to a Chinese or maths question on the next page.
- Fix: the button, its count and the list on the results page now use only the weak areas of the
  open subject.
- Each subject tab shows a small count when weak areas are waiting there.
- Model and effort: Claude Fable 5.2.

## v1.6.1 — Coherent vector icon system (2026-09-13)

- Replaced every active-interface emoji with a locally bundled SVG icon system informed by
  Lucide's consistent 24×24 stroke language. The adapted icons use rounded 1.9-pixel strokes,
  a restrained secondary fill, `currentColor`, and the existing WWM Edu palette.
- Added purpose-drawn icons for all Mathematics and language topics, subject tabs, Daily and
  Assessment cards, mixed and weak-area practice, profile, audio, leaderboard, navigation,
  feedback, explanations, and the owl guide. No package, webfont, runtime request, or external
  asset was added.
- Rebuilt all nine badge symbols as tier-coloured vector marks. Badge shelf, unlock notice,
  gallery, result stars, streaks, and leaderboard activity now share the same sharp visual style
  at mobile and desktop sizes.
- Icon names are a typed union, so question generators, remotely added topic fallbacks, and badge
  definitions cannot silently reference an unsupported icon. The content check rejects emoji in
  active TypeScript, TSX, and CSS source.
- Design reference and licensing context are recorded in `ICON-SOURCES.md`, with the full upstream
  notice in `LUCIDE-LICENSE.txt`. WWM Edu's local icon implementation is dependency-free and
  adapted to this app's two-tone theme.
- Refined geometry, stroke completeness, and visual balance across the icon set: restored stroked
  outer contours to owl, medal, brain, calendar, clipboard, calculator, book, and multiply; aligned
  check and x as matched twin circles; harmonised arithmetic topic tiles (hash, plus-minus, multiply)
  with consistent footprints; perfected symmetric decimal numerals; eliminated ray clipping in
  lightbulb; and balanced the clock timepiece.


## v1.6.0 — Assessment Practice papers (2026-09-13)

- Added a separate Assessment Practice mode for Mathematics, English, and Chinese while keeping
  Daily Challenge, topic practice, and the v1.1.1 visual system intact. The selected Home subject
  and difficulty determine the paper.
- Each paper contains 20 objectively marked questions. Mathematics covers all 12 topic generators;
  English and Chinese use exactly five questions from each of their four topics. Every paper stays
  within one internal difficulty tier and rejects duplicate prompts and IDs.
- Assessment answers stay hidden until submission. Learners can move backwards and forwards, use
  a numbered answered-item navigator, and review a clear warning before submitting unanswered
  items. Results then show the score, mistakes, correct answers, and explanations through the
  existing feedback screen.
- Assessment attempts update per-topic practice totals and the weak-area queue, but do not award
  topic stars from the paper's small per-topic groups or enter the Daily leaderboard. Existing
  constructed-response studios remain separate and unscored.
- The mode calls itself an internal practice format and does not claim an official paper structure,
  time limit, weighting, or KPM endorsement. Official 2026 material verifies a central Year 4
  Malaysian Learning Matrix and its literacy/numeracy purpose, but no public official blueprint
  was found for the item-level format.
- Added deterministic checks for 120 generated papers across three subjects and both tiers,
  including paper length, topic balance, tier isolation, unique prompts and IDs, objective-only
  marking, blank submissions, perfect submissions, and streak calculations.
- Question navigation moves keyboard and screen-reader focus to the new prompt. Progress checks
  also guard per-topic totals, preserved star/streak mastery, weak-area misses, and history IDs.
- Blank numeric answers cannot equal zero, the four core language-topic slots stay fixed when a
  custom KV pack is present, and each paper keeps one stable anti-repeat snapshot for its lifetime.
  Leaving after answering now requires a deliberate choice so an accidental tap cannot discard
  a partly completed 20-question paper.

## v1.5.2 — Readable clock faces, skippable self-checks, drafts on Results (2026-09-07)

- Clock diagrams now carry all sixty minute ticks with the twelve hour positions marked, and the
  numerals moved inside the tick ring clear of the hands. Advanced questions ask for times such as
  10:50, which could not be read off a face carrying only the 12/3/6/9 numerals.
- The clock generator now includes 12 o'clock (it drew hours 1–11 only), and its explanation names
  the resulting time instead of describing the hour hand as "the hour after 11".
- A learner stuck on a writing prompt can choose "Skip this one and see the example". The example
  and rubric still appear, the item stays unscored, and Results marks it "(skipped)" — previously
  the only way past a blank draft was to abandon the session.
- Results now shows what the learner actually wrote beside each model response. Drafts stay in
  memory for that screen only: they are never written to local storage and never uploaded.
- The ruler question referred to a pencil while the diagram drew a plain line; the prompt and its
  text alternative now both describe the line above the ruler.

## v1.5.1 — Angle diagram fix and lazily loaded studio banks (2026-09-07)

- Fixed obtuse angle diagrams. The arm of a 145° angle ended at x = −29 in a 230-wide viewBox, so
  the browser clipped it at the card edge; 120° sat on the boundary. The vertex moved to (110, 170)
  with a shorter 100-unit arm in a 260-wide viewBox, and the degree label now sits on the angle's
  bisector instead of a fixed point, clear of both arms at every angle in use.
- Extracted every data-dependent diagram coordinate into `src/components/visual-geometry.ts`, a
  pure module shared by `QuestionVisual` and the checks. `scripts/check-content.ts` now asserts
  that no generated visual places a point outside its own viewBox, and exercises both difficulty
  tiers — the widest angles and finest clock times are advanced-only, so the previous
  standard-tier-only sweep could not have caught this.
- The three studio banks moved to `src/content/constructed/drafts.ts` and load on demand, like the
  English and Chinese banks. The initial production JavaScript fell from 344.63 kB to 324.38 kB
  (110.37 kB to 103.18 kB gzip), with the studio prompts in their own 21.59 kB chunk.

## v1.5.0 — Constructed response and visual Mathematics (2026-09-06)

- Added Maths Reasoning, English Writing, and Chinese Writing studios in the existing topic-card
  interface. Each ten-item session combines three drafted self-checks with seven objectively
  marked questions, so learners practise explaining and composing without losing normal practice.
- Self-checks use a write-first flow, then reveal an age-appropriate example and a three-point
  rubric. Learners may honestly leave unmet criteria unticked. These items are explicitly
  unscored and excluded from accuracy, stars, streaks, badges, leaderboards, mistake review, and
  weak-area scheduling; Results reports them separately.
- Added dependency-free, accessible SVG bar charts, analogue clocks, angle diagrams, and
  ruler-measurement questions. Every visual carries a bilingual text alternative, and its answer
  is calculated from the same typed values used to draw it.
- Completed an internal editorial audit of all 240 Chinese questions. Corrected concrete
  clarity and consistency issues involving idiomatic question wording, direct-speech punctuation,
  `而是`, answer-format cues, and Malaysian school terms such as `课室`, `橡皮擦`, and `星期一`.
  This is an internal content review, not a credentialed teacher endorsement.
- Added regression coverage for constructed prompt/model/rubric integrity, requested sentence
  counts, stable IDs, unscored-answer filtering, session composition, four-choice visual
  uniqueness, visual accessibility labels, and ruler answer calculations.

## v1.4.0 — Three-subject polish and lazy content loading (2026-09-06)

- Mixed Practice now matches its label: every session contains four Mathematics, three English,
  and three Chinese questions at the selected difficulty. Daily Challenge remains its separate,
  deterministic Standard-tier session.
- The selected subject tab is stored with the existing local preferences, so returning from a
  topic no longer resets English or Chinese learners to Mathematics.
- Added Chinese Champion / 华文小达人 with bronze, silver, and gold progress across the four
  Chinese topics. Review and mixed pseudo-topics remain excluded from achievement counts.
- Updated the landing-page card to advertise Mathematics, English, and Chinese as three complete
  subjects, including mistake review and weak-area practice.
- The document language now follows the interface (`en` or `zh-Hans`), with question-level
  language hints for assessed English and Chinese text to improve screen-reader pronunciation.
- Split the bundled language banks into on-demand English and Chinese chunks. The initial
  production JavaScript fell from 703.16 kB to 311.86 kB (190.79 kB to 98.97 kB gzip), and the
  previous large-chunk build warning is gone. Selecting a language preloads its bank; mixed,
  daily, and weak-area sessions await every subject they need and show a bilingual loading status.
- Verified all 24,000 generated Mathematics questions, 600 curated language questions, 4/3/3
  mixed-session composition in both tiers, nine badge definitions, TypeScript, app and landing
  lint, production chunk output, and interactive browser flows.

## v1.3.0 — Mistake review and weak-area practice (2026-09-05)

- Results now retain the completed session long enough to show every missed question, the
  learner's answer, the correct answer, and the existing bilingual explanation together.
- Wrong answers feed a local weak-skill queue grouped by topic and difficulty. Results recommends
  the most urgent topics, and Home exposes a review action whenever practice is due.
- Weak-area sessions generate fresh questions from the affected topics instead of replaying the
  same answers. Reaching at least 80% schedules the skill again after one day and then three days;
  a third successful review clears it, while another mistake returns it to immediate practice.
- Review progress is backward-compatible and intentionally local-only; account, leaderboard,
  scoring, question-bank, and remote progress formats are unchanged.
- Added regression checks for queue creation, due-date scheduling, fresh ten-question remediation
  sessions, mastery removal, and reset-on-error behavior.

## v1.2.0 — Year 4 curriculum and three-subject content expansion (2026-09-05)

- Added Chinese / 华文 as a full subject in the existing v1.1.1 subject-tab and
  topic-card design: 字词运用, 句子与标点, 阅读理解, and 习作基础 contain 240 original
  questions, evenly split between Standard and Advanced practice.
- Expanded the four English banks from 245 to 360 questions (45 per tier in each
  topic), repaired ambiguous clozes and sentence ordering, corrected inaccurate
  vocabulary and grammar explanations, and added functional texts, editing,
  inference, dialogue, and dictionary skills.
- Expanded Mathematics from 10 to 12 topics with Coordinates & Ratio and Data
  Handling. Added patterns, odd/even, contextual multi-step reasoning, mixed and
  improper fractions, triangle area, angles, line relationships, payment methods,
  budgeting, measurement-unit suitability, and corrected Year 4 ranges and
  division/fraction defects.
- Updated Daily Challenge to four maths, three English, and three Chinese questions.
  Language sessions now preserve the chosen tier, shuffle choices at runtime,
  namespace IDs, and avoid recently served or duplicate questions; maths sessions
  also prevent duplicate stems.
- Strengthened bundled and KV-upload validation for both language subjects:
  explanations, tier depth, unique prompts/choices, positive versions, topic
  namespaces, and safe override precedence are enforced by shared validation.
- Added `CURRICULUM-AUDIT.md`, separating verified KPM/Parliament curriculum and
  MPT4 policy from inferred practice conventions and documenting remaining engine
  limits. WWM Edu makes no official-endorsement or exact-paper-format claim.
- Verified: `npm run check --prefix apps/wwm-edu` (24,000 generated questions,
  600 curated questions, 576 complete sessions, 31 daily sets, malformed packs,
  and 8,652 independent maths answer recalculations), `npx tsc -b --force`, app
  and Education API lint, app production build, and browser checks of Chinese
  navigation, reading feedback, and multiline data charts.

## v1.1.1 — Main-site return control (2026-09-05)

- Added a persistent back-arrow button to the Education Lab header that returns directly to the
  WWM Lab homepage at `/`, with bilingual accessible text and desktop/mobile interaction states.
- No exercise content, scoring, progress, account, or sync behavior changed.

## v1.1.0 — Learning experience design refresh (2026-09-05)

- **Clearer Home hierarchy** — replaced the flat catalogue opening with a focused learning
  journey: a welcoming Mixed Practice hero, prominent Daily Challenge, compact badge shelf, and
  a dedicated topic browser. Math and English now switch through accessible subject tabs, while
  the existing Standard/Advanced control stays close to the topics it affects.
- **More informative topic cards** — cards now show existing stars and best-streak progress, use
  stronger icon containers and mastery indicators, and retain the original topic names and
  selection behavior. No question banks, generators, scoring thresholds, or saved-data fields
  changed.
- **Focused practice flow** — added topic context, a segmented ten-question progress track, a
  visible exit control, a lightweight owl coach, answer labels, and an integrated feedback/Next
  action. MCQ and numeric-keypad sessions keep their original answer validation and session logic.
- **Cohesive rewards and secondary screens** — Results, Badges, Leaderboard, and Profile now share
  the same cards, typography, elevation, responsive spacing, and interaction states. Results uses
  the existing score, streak, stars, and earned badges; no new reward currency or mechanics were
  introduced.
- **Responsive and accessible polish** — preserved large touch targets, restored Profile access
  in the compact header, added visible keyboard focus, Escape-to-close for the profile dialog,
  dialog semantics, live answer feedback, and a reduced-motion mode via the system preference.
- Verified: `npx tsc -b --force`, `npm run check --prefix apps/wwm-edu` (20,000 generated math
  questions, 245 English questions, badge checks), app-only production build, and interactive
  browser checks at desktop and 390 px mobile widths in English and Chinese.

## v1.0.0 — Phase 4: badges & rewards (2026-09-05)

- **Badge system** — 8 badges × 3 tiers (bronze/silver/gold), 24 achievements total: Topic Master
  (3-star topics), Streak Hero (best streak), Daily Regular (distinct Daily Challenge days),
  Perfect Day (10/10 Daily Challenges), Question Crusher (total attempts), Sharp Shooter (overall
  accuracy, gated at ≥100 attempts so one lucky session can't fake gold), Math Explorer / Word
  Wizard (breadth across math/English topics tried). Catalogue + thresholds live in
  `src/engine/badges.ts`.
- **Derived, not persisted** — the key design decision this phase: `computeBadges(state)` is a
  pure function of the existing `EduState` (`perTopic` + `dailyResults`). No new field was added
  to the localStorage schema, `sanitize()`, or `mergeEduState`, and zero migration was needed for
  existing saved blobs. Because badges are recomputed from data that already syncs across devices
  via Phase 3's progress sync, badges sync for free — there is no separate "unlocked badge ids"
  blob that could ever drift out of sync with a player's actual stats.
  `newlyEarnedBadges(before, after)` diffs two `computeBadges()` snapshots to detect a tier bump
  (including null → bronze) for the Results-screen celebration.
- **UI** — a compact `BadgeShelf` strip on Home (between the difficulty picker and the Daily
  Challenge card) shows up to 6 earned badges plus a count, or a nudge to play if none are earned
  yet; a full `Badges` gallery screen (🎖️ header button) shows all 8 badges with tier-colored
  rings, progress bars toward the next tier, and a MAX marker for gold. Results shows a
  celebration block with a new ascending-arpeggio `playBadgeUnlock()` SFX when a session crosses a
  threshold.
- **Daily Challenge counts toward the aggregate badges** — caught by an independent Codex review
  of the diff. Daily sessions are recorded only in `dailyResults` (`App.tsx`'s `finishExercise`
  calls `recordDailyResult`, never `recordSession`), so the first cut of `totalAttempts` /
  `totalCorrect` / best-streak read `perTopic` alone and a kid who mainly played the Daily
  Challenge would never have advanced Question Crusher, Sharp Shooter or Streak Hero. All three
  metrics now fold the dailies in (one day = one session's worth of questions, using the stored
  best result per date), with regression checks in the sanity script.
- **1.0.0 release flip** — the 4-phase plan (math core, English + Daily Challenge, online backend,
  badges & rewards) is complete; the wwm-edu card on the landing page moved from "in progress" to
  "live". `apps/wwm-edu/package.json` was already at `1.0.0`.
- Verified: `npx tsc -b --force` clean, `npm run check` (20,000 math questions + 4 English packs +
  new badge unit checks: empty state, bronze/gold threshold crossings per badge, the sharp-shooter
  100-attempt gate, and `newlyEarnedBadges` diffing) all passing, full root `npm run build`, and a
  browser check with a seeded localStorage blob (fresh, backward-compat pre-Phase-2 shape, and a
  crossed-threshold session) in both English and Chinese.

## v0.4.0 — Phase 3: online backend (2026-07-11)

- **Accounts** — nickname + 4-6 digit PIN, hashed client-side (SHA-256) into an anonymous
  userKey; no email/PII, restore on any device by re-entering both. Profile UI on Home.
- **Progress sync** — offline-first: localStorage remains source of truth; fire-and-forget
  push after sessions, pull+merge on sign-in (per-topic keep-better rules). App fully
  functional offline/dev with zero console noise.
- **Weekly leaderboard** — 🏆 screen; weekly total = sum of best Daily Challenge score per day,
  top 20 shown, top 50 stored per ISO week. Server validates score range and date (±1 day).
- **Content overrides + admin** — hidden `#admin` page: paste a question-pack JSON, validated
  client- and server-side, stored in KV; packs with new ids appear as new topic cards without a
  redeploy, same-id packs override repo banks. Requires `EDU_ADMIN_KEY` env var (CF dashboard;
  `.dev.vars` locally).
- New Pages Functions: `functions/api/edu/{progress,leaderboard,content}.ts` — all state in the
  existing `VISITS` KV namespace under `edu:user:*` / `edu:lb:*` / `edu:pack:*` keys.
- Verified via `wrangler pages dev` (curl round-trips incl. 400/401/413 guards, best-per-day
  dedupe) + full browser flow (account → daily → leaderboard, admin upload/delete).

## v0.3.0 — Phase 2: English subject + Daily Challenge (2026-07-11, commit `1d39348`)

- **English subject** — four curated question banks (`src/content/english/`): Grammar (65),
  Vocabulary (60), Sentences (60), Comprehension (60) = 245 questions at KSSR S4 / CEFR A1-A2
  level, each with standard/advanced tiers. Pack schema + dependency-free runtime validator in
  `src/content/schema.ts`.
- **Anti-repeat sampling** — the app remembers the last ~200 served English question ids
  (localStorage) so daily practice doesn't recycle questions.
- **Daily Challenge** — date-seeded session (7 math + 3 English, always standard tier), identical
  for every player on a given local date; best-of-day score stored and shown on the Home card.
- **Content QA** — all 245 questions reviewed by Gemini 3.1 Pro for ambiguity/level; 6 fixed
  (two-defensible-answer items like "at/on the weekend", "Take/Have a shower"; one over-level
  choice phrase). 5 flagged items kept deliberately as advanced-tier stretch content.
- Sanity script extended to validate every pack (≥60 questions, unique ids, answer ∈ choices).
- Old localStorage blobs load unchanged (new fields optional with safe defaults).

## v0.2.0 — Second-half-year math topics (2026-07-10, commit `2e80385`)

- Six new procedural generators completing the KSSR S4 DSKP year: 🍕 Fractions, 🔟 Decimals,
  💯 Percentages, ⏰ Time, 📏 Measurement (length/mass/volume), 📐 Shapes
  (perimeter/area/volume) — each bilingual with standard + advanced tiers.
- `GeneratorMeta.term` tag (1 | 2); Home topic grid grouped into "First Half Year / 上半年" and
  "Second Half Year / 下半年" sections. Mixed Practice spans all 10 topics.
- Sanity coverage now 20,000 generated questions per run (10 generators × 1000 × 2 difficulties).
- Site: Education Lab section moved above Lab Experiments on the landing page.

## v0.1.0 — Phase 1: Math core (2026-07-10, commit `9a72010`)

- New public-source sub-app at `/apps/wwm-edu/` (React 19 + Vite + TS, modeled on memory-card).
- Seeded-RNG question engine (mulberry32) with four generators: Whole Numbers, Addition &
  Subtraction, Multiplication & Division, Money (RM) — computed answers, common-student-error
  MCQ distractors, bilingual EN/简体中文 prompts, standard + advanced tiers.
- 10-question sessions: MCQ buttons + numeric on-screen keypad, immediate feedback with worked
  explanations, streak 🔥 counter, results screen with stars.
- Procedural WebAudio sound effects (mutable), kid-friendly responsive UI.
- localStorage progress (`wwm-edu:v1`): per-topic attempts/correct/best-streak/stars.
- Generator sanity script (`npm run check`) — 8,000 questions per run at launch.
- Landing page gained the "Education Lab" section; root build includes the app.
- Post-review fix: numeric answers compare by value, not string ("25" counts for "25.00").

---

## Planned

- **v0.4.0 — Phase 3 (in progress):** nickname + PIN accounts, online progress sync (KV),
  weekly leaderboard from Daily Challenge scores, KV content-override packs + hidden `#admin`
  upload page. Requires `EDU_ADMIN_KEY` env var in the Cloudflare Pages dashboard for admin
  uploads.
- **v0.5.0 — Phase 4:** polish — mascot/feedback animations, badges & streak rewards, more
  advanced-tier content, accessibility audit; landing card flips from "in progress" to "live".
