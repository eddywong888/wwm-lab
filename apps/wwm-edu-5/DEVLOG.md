# WWM Edu Standard 5 — DEVLOG

## v1.3.1 — 2026-12-07 — today's page shown on every cover
Model and effort: Claude Fable 5.2. Owner request.
- Each book cover now shows its own daily page: "Today: 8/10" in red once done, "Today: to do"
  until then, so a child can see from the desk which books still have a page waiting.
- The class ranking explains the scoring: one page per book, up to 10 points each, 30 a day.
- Same idea in Standard 4 (v1.6.5). Checked by screenshot at 390px and 1100px, EN and 中文.

## v1.3.0 — 2026-12-07 — a daily page for each book, diagrams for composite shapes
Model and effort: Claude Fable 5.2. Owner request (suggestions 3 and 4).
- Today's page is now one page per book: 10 standard questions from the open book only, the same
  for everyone that day. Before, one page mixed 4 maths, 3 English and 3 Chinese questions.
- Results are saved per book (`dailyResults` key `date:subject`). Old results still load and count.
- Class ranking: each book's page scores up to 10, so a day can add up to 30. The API takes an
  optional `book`; a request without it behaves as before. "Days played" counts dates, not pages.
- Stickers: "Daily regular" and "Perfect page" still count days; question totals count every page.
- Composite shapes (joined rectangle and square, polygon on a square, rectangle with a triangle,
  two joined cuboids) now come with a labelled drawing marked "Not drawn to scale". New `diagram`
  visual type; shapes are laid out in `grades/s5/math/diagrams.ts`.
- Checks: every composite question must have a diagram, every label must be a length the question
  states, no point may fall outside the drawing; daily pages stay in their subject for 31 days.
- Verified: check suite, lint, root build, a fake-store run of the ranking API, and a headless
  browser run of the daily page in all three books. Diagrams were reviewed on a 24-case sheet and
  in the app at 390px in both languages.

## v1.2.1 — 2026-12-06 — mixed practice stays in one book
Model and effort: Claude Fable 5.2. Owner request.
- "Mixed practice" now mixes the topics of the open book only: maths gives 10 maths questions,
  English 10 English, Chinese 10 Chinese. Before, it gave 4 maths, 3 English and 3 Chinese.
- It is saved under `math-mixed`, `english-mixed` or `chinese-mixed` (`mixedTopicFor(subject)`
  in `engine/session.ts`). The old three-subject `mixed` id still generates, for old records.
- New check in `scripts/check-content.ts`: 20 seeds per subject and tier never leave the book.
- "Today's page" still covers all three subjects by design. Same change in Standard 4 (v1.6.3).

## v1.2.0 — 2026-12-06 — weak areas on the covers, more studio prompts
Model and effort: Claude Fable 5.2 (lead, review) with three Fable 5.2 writers for the prompts.
- Each book cover now carries a small red slip ("3 to practise") when weak areas are waiting in
  that book, so they are not forgotten now that weak-area practice stays in the open book.
- Studios: 30 new prompts with model answers and checklists, 10 per subject (5 standard,
  5 advanced), so each studio has 20. They live in `drafts-<subject>-2.ts`.
- Every number in the new maths model answers was recomputed; the English and Chinese model
  answers pass the sentence-count check.
- The same weak-area fix went into the Standard 4 app (its v1.6.2).

## v1.1.1 — 2026-12-06 — weak-area practice stays in one book
Model and effort: Claude Fable 5.2. Owner bug report from a screenshot.
- Bug: "Practise weak areas" drew from every subject, so an English review could switch to a
  Chinese or maths question on the next page.
- Fix: the button, its count and the list on the results page now use only the weak areas of the
  open exercise book. Weak areas in the other books wait there.
- Mixed practice and Today's page still mix the three subjects on purpose.

## v1.1.0 — 2026-12-06 — a second pack for every language topic
Model and effort: Claude Fable 5.2 (lead, review) with eight Fable 5.2 writers, one per pack;
DeepSeek (chat, two blind passes; v4-pro on the disputed ones) as an outside reader.
- English: grammar, vocabulary, sentences and comprehension each gain 60 questions (now 150 each).
- Chinese: 字词运用, 句子与标点, 阅读理解 and 习作基础 each gain 60 questions (now 120 each).
- Language bank total: 1,080 questions (was 600), half standard and half advanced.
- New packs are `*-2.json` beside the first ones; the first packs are unchanged.
- No new question depends on letter-layout conventions, which readers disputed last time.
- Outside audit of the 480 new questions: 473 agreed in both passes; the stronger model then
  agreed with the key on all 7 disputed ones, so no key was changed.

## v1.0.2 — 2026-12-06 — outside audit fixes
Model and effort: Claude Fable 5.2, with DeepSeek (chat, two blind passes; v4-pro on the disputed
ones) as an outside reader over all 600 language questions and 520 sampled maths questions.
- Percentages: "32.5 out of 50 questions" could be generated; the part is now always whole.
- Time: date-span questions now say that both dates count, and the answer counts both.
- English s5-038: the pronoun question could be read two ways; rewritten.
- Chinese zh5-write-057: no longer depends on the order of signature and date, which readers
  disputed; it now tests the position of the salutation.
- Check script: independent checks added for the two maths cases.

## v1.0.1 — 2026-12-06 — marking colours
Model and effort: Claude Fable 5.2. Owner feedback from a screenshot.
- Correct answers are now marked in green (tick, "Correct" note and its explanation, margin tick,
  contents-page ticks); wrong answers stay red. Shape still differs too, so colour is not the only cue.
- The 田字格 grid on the Chinese paper is about half as strong, so it sits behind the text.

## v1.0.0 — 2026-12-06 — first release
Model and effort: Claude Fable 5.2 (lead: structure, maths generators, interface, checks), with
subagents for curriculum research, the eight question packs, the studio drafts and two independent
content reviews.

- Forked from WWM Edu Standard 4 (v1.6.1) into `apps/wwm-edu-5`, with year-specific content behind
  `src/grades/` so Standard 4 can move in later.
- Curriculum: `CURRICULUM-AUDIT.md`, read from the Year 5 DSKP documents (Mathematics, Chinese) and
  the Year 5 SJK English scheme of work, with Year 4/Year 6 boundaries checked for mathematics.
- Mathematics: 13 new generators for Year 5 (whole numbers to 1,000,000, primes, mixed operations
  with brackets, unknowns, money with savings and credit, multiplying fractions, decimals,
  percentages above 100%, time, measurement, regular polygons and composite shapes, coordinates,
  ratio and proportion, pie charts and averages). 26,000 generated questions checked per run;
  about 13,000 recalculated by an independent calculator in the check script.
- English: four new packs, 90 questions each (grammar, vocabulary, sentences, comprehension).
- Chinese: four new packs, 60 questions each (字词运用, 句子与标点, 阅读理解, 习作基础).
- Writing and reasoning: 30 new self-check prompts with model answers and checklists.
- Interface: redesigned as a school exercise book. Squared paper for maths, ruled paper for
  English, 田字格 for Chinese; pencil answers one digit per square; marking in red ink with drawn
  ticks and crosses; results with a circled score and a rubber stamp; sticker page; class ranking.
- Accounts: the same nickname and secret number as Standard 4, with separate progress, ranking and
  content packs (`g=5` on the three `/api/edu/*` functions, KV prefix `edu:s5:`).
