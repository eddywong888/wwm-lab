import assert from 'node:assert/strict';
import { REPO_PACKS, sampleBank, ENGLISH_TOPICS, CHINESE_TOPICS, mergePacks } from '../src/engine/english';
import { validatePack, normalizeText } from '../src/content/schema';
import { makeRng } from '../src/engine/rng';
import { topicSubject } from '../src/engine/topic-meta';
import { generateSession, generateDailySession, generateReviewSession, MIXED_TOPIC_ID, mixedTopicFor, questionFingerprint, scoredSessionAnswers } from '../src/engine/session';
import { MATH_GENERATORS } from '../src/engine/math';
import type { AnswerRecord, Question } from '../src/engine/types';
import { applyAssessmentProgress, applyReviewProgress, getDueReviewSkills, starsForSession, type EduState } from '../src/store/local';
import { CONSTRUCTED_TOPICS, validateConstructedContent } from '../src/engine/constructed';
import { visualGeometry } from '../src/components/visual-geometry';
import { ASSESSMENT_QUESTION_COUNT, assessmentSourceId, generateAssessmentPaper, markAssessment, validateAssessmentPaper } from '../src/engine/assessment';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function emptyState(): EduState {
  return { lang: 'en', subject: 'math', difficulty: 'standard', muted: true, perTopic: {}, englishServedIds: [], dailyResults: {}, reviewSkills: {} };
}

function close(actual: number, expected: number, label: string) {
  assert.ok(Math.abs(actual - expected) < 0.0000001, `${label}: ${actual} != ${expected}`);
}

/** "3/8", "2 1/4", "RM1,234.50" or "6" as a number. */
function value(text: string): number {
  const clean = text.replace(/RM|,/g, '').trim();
  const match = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(clean);
  return match ? Number(match[1] ?? 0) + Number(match[2]) / Number(match[3]) : Number(clean);
}

/**
 * A second, independent calculator: reads the sum a pupil sees and works it out
 * with ordinary precedence and brackets. It shares no code with the generators.
 */
function evaluate(expression: string): number {
  const tokens = expression
    .replace(/RM|,/g, '')
    .replace(/(\d+) (\d+)\/(\d+)/g, (_, w, n, d) => `(${w}+${n}/${d})`)
    .replace(/(?<![\d)])(\d+)\/(\d+)/g, '($1/$2)')
    .match(/\d+(?:\.\d+)?|[()+\-−×÷/]/g) ?? [];
  let position = 0;
  const peek = () => tokens[position];
  const next = () => tokens[position++];
  function atom(): number {
    const token = next();
    if (token === '(') { const inner = sum(); assert.equal(next(), ')'); return inner; }
    return Number(token);
  }
  function product(): number {
    let result = atom();
    while (peek() === '×' || peek() === '÷' || peek() === '/') { const op = next(); const right = atom(); result = op === '×' ? result * right : result / right; }
    return result;
  }
  function sum(): number {
    let result = product();
    while (peek() === '+' || peek() === '−' || peek() === '-') { const op = next(); const right = product(); result = op === '+' ? result + right : result - right; }
    return result;
  }
  const result = sum();
  assert.equal(position, tokens.length, `Unparsed expression: ${expression}`);
  return result;
}

const UNIT_FACTORS: Record<string, number> = { 'cm>mm': 10, 'm>cm': 100, 'km>m': 1000, 'kg>g': 1000, 'l>ml': 1000, 'hour>minutes': 60, 'day>hours': 24, 'year>months': 12, 'decade>years': 10, 'century>decades': 10, 'century>years': 100 };
const singular = (unit: string) => unit.replace(/^(hour|day|year|decade)s$/, '$1').replace(/^centuries$/, 'century');

export function verifyMathAnswer(q: Question): boolean {
  const text = q.prompt.en;
  const actual = value(q.answer.replace(/ cm²$/, ''));
  assert.ok(text.length > 0);
  if (q.choices && q.id.startsWith('fr-')) {
    assert.equal(q.choices.filter((choice) => Math.abs(value(choice) - actual) < 1e-9).length, 1, `${q.id}: two choices have the same value`);
  }
  // Any plain sum shown as "... = ?".
  const sum = /^([\d.,RM()+−×÷/ ]+) = \?/.exec(text);
  if (sum) { close(actual, evaluate(sum[1]), q.id); return true; }
  // One unknown letter: put the answer back and both sides must agree.
  const unknown = /^(.+) = ([\d,]+)\. Find the value of ([a-z])\.$/.exec(text);
  if (unknown) { close(evaluate(unknown[1].replace(unknown[3], q.answer)), value(unknown[2]), q.id); return true; }
  const conversion = /^((?:\d+ )?\d+\/\d+|[\d.,]+) (\w+)(?: ([+−]) (\d+) \w+)? = \? (\w+)$/.exec(text);
  if (conversion) {
    const [, amount, from, sign, extra, to] = conversion;
    const factor = UNIT_FACTORS[`${singular(from)}>${to}`];
    if (factor) { close(actual, value(amount) * factor + (sign ? (sign === '+' ? 1 : -1) * Number(extra) : 0), q.id); return true; }
    const back = UNIT_FACTORS[`${to}>${from}`];
    if (back) { close(actual, value(amount) / back, q.id); return true; }
  }
  const round = /^Round ([\d,.]+) to (?:the nearest (\w+(?: \w+)?)|(\d) decimal places?)\.$/.exec(text);
  if (round) {
    const unit = round[3] ? 10 ** -Number(round[3]) : { 'whole number': 1, ten: 10, hundred: 100, thousand: 1000, 'ten thousand': 10_000, 'hundred thousand': 100_000 }[round[2]]!;
    close(actual, Math.round(value(round[1]) / unit + 1e-9) * unit, q.id);
    return true;
  }
  const score = /answered ([\d.]+) out of (\d+) questions|had (\d+) members\. This year it has ([\d.]+)\./.exec(text);
  if (score) {
    const part = Number(score[1] ?? score[4]); const whole = Number(score[2] ?? score[3]);
    assert.ok(Number.isInteger(part), `${q.id}: ${part} is not a whole number of things`);
    close(actual, part / whole * 100, q.id);
    return true;
  }
  const dates = /from (\d+) (\w+) (\d{4}) to (\d+) (\w+) (\d{4}), counting both/.exec(text);
  if (dates) {
    const month = (name: string) => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(name);
    const first = Date.UTC(Number(dates[3]), month(dates[2]), Number(dates[1]));
    const last = Date.UTC(Number(dates[6]), month(dates[5]), Number(dates[4]));
    close(actual, (last - first) / 86_400_000 + 1, q.id);
    return true;
  }
  const percentOf = /^What is (\d+)% of ([\d,]+) /.exec(text);
  if (percentOf) { close(actual, Number(percentOf[1]) * value(percentOf[2]) / 100, q.id); return true; }
  const mixedPercent = /^Write (\d+) (\d+)\/(\d+) as a percentage/.exec(text);
  if (mixedPercent) { close(actual, (Number(mixedPercent[1]) + Number(mixedPercent[2]) / Number(mixedPercent[3])) * 100, q.id); return true; }
  const toMixed = /^Write (\d+)% as a mixed number/.exec(text);
  if (toMixed) { close(actual, Number(toMixed[1]) / 100, q.id); return true; }
  const stats = /: ([\d, ]+)\. What is the (mode|median|mean|range)\?$/.exec(text);
  if (stats) {
    const list = stats[1].split(', ').map(Number).sort((x, y) => x - y);
    const frequency = (n: number) => list.filter((item) => item === n).length;
    const expected = stats[2] === 'mean' ? list.reduce((x, y) => x + y, 0) / list.length
      : stats[2] === 'median' ? list[(list.length - 1) / 2]
      : stats[2] === 'range' ? list[list.length - 1] - list[0]
      : [...list].sort((x, y) => frequency(y) - frequency(x))[0];
    close(actual, expected, q.id);
    if (stats[2] === 'mode') assert.equal(list.filter((n) => frequency(n) === frequency(expected)).length, frequency(expected), `${q.id}: more than one mode`);
    return true;
  }
  const distance = /at \((\d+), (\d+)\) and point Q is at \((\d+), (\d+)\)\. What is the (horizontal|vertical)/.exec(text);
  if (distance) {
    const [x1, y1, x2, y2] = distance.slice(1, 5).map(Number);
    assert.equal(distance[5] === 'horizontal' ? y1 : x1, distance[5] === 'horizontal' ? y2 : x2, `${q.id}: points are not on one line`);
    close(actual, Math.abs(distance[5] === 'horizontal' ? x2 - x1 : y2 - y1), q.id);
    return true;
  }
  const volume = /cuboid (\d+) cm × (\d+) cm × (\d+) cm to (?:a cube of side (\d+) cm|another cuboid (\d+) cm × (\d+) cm × (\d+) cm)/.exec(text);
  if (volume) {
    const n = volume.slice(1).map(Number);
    close(actual, n[0] * n[1] * n[2] + (volume[4] ? n[3] ** 3 : n[4] * n[5] * n[6]), q.id);
    return true;
  }
  if (q.visual?.type === 'pie-chart') {
    assert.equal(q.visual.percents.reduce((x, y) => x + y, 0), 100, `${q.id}: sectors must total 100%`);
    const missing = /The percentage for (.+) is not shown/.exec(text);
    if (missing) {
      const index = q.visual.categories.findIndex((category) => category.en === missing[1]);
      assert.equal(q.visual.hidden, index, `${q.id}: the asked sector must be the hidden one`);
      close(actual, 100 - q.visual.percents.filter((_, i) => i !== index).reduce((x, y) => x + y, 0), q.id);
      return true;
    }
    assert.equal(q.visual.hidden, -1);
    const count = /There are ([\d,]+) \w+ altogether\. How many are in (.+)\?$/.exec(text);
    if (count) {
      close(actual, value(count[1]) * q.visual.percents[q.visual.categories.findIndex((category) => category.en === count[2])] / 100, q.id);
      return true;
    }
  }
  if (q.id.startsWith('wn-words-') || q.id.startsWith('wn-value-') || q.id.startsWith('wn-pattern-')) { assert.ok(actual <= 1_000_000, `${q.id}: beyond 1,000,000`); }
  if (q.kind === 'numeric') assert.ok(actual >= 0, `${q.id}: negative answer`);
  return false;
}

export function checkContentIntegrity() {
  function sourceFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? sourceFiles(path) : /\.(?:css|ts|tsx)$/.test(entry.name) ? [path] : [];
    });
  }
  const sourceDirectory = new URL('../src', import.meta.url).pathname;
  for (const file of sourceFiles(sourceDirectory)) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /\p{Extended_Pictographic}/u, `${file}: active UI source must use the SVG icon system instead of emoji`);
  }
  const ids = new Set<string>();
  const prompts = { en: new Set<string>(), zh: new Set<string>() };
  for (const pack of REPO_PACKS) {
    assert.ok(validatePack(pack).ok, pack.id);
    assert.ok(!ids.has(pack.id), `Duplicate pack ${pack.id}`);
    ids.add(pack.id);
    for (const q of pack.questions) {
      assert.ok(q.explain?.en.trim() && q.explain.zh.trim(), q.id);
      for (const lang of ['en', 'zh'] as const) {
        const key = `${pack.subject}:${normalizeText(q.prompt[lang])}`;
        assert.ok(!prompts[lang].has(key), `Duplicate ${lang} bank question: ${q.id}`);
        prompts[lang].add(key);
      }
      if (pack.subject === 'chinese') assert.match(q.prompt.en, /[\u3400-\u9fff]/, 'Chinese assessed text retained with English UI');
    }
    for (const tier of ['standard', 'advanced'] as const) {
      const pool = pack.questions.filter((q) => q.difficulty === tier);
      assert.ok(pool.length >= 30, `${pack.id}/${tier}: inadequate bank depth`);
    }
  }
  const chineseQuestions = REPO_PACKS.filter((pack) => pack.subject === 'chinese').flatMap((pack) => pack.questions);
  assert.equal(chineseQuestions.length, 480, 'Expected all 480 Chinese bank questions in the editorial audit');
  for (const question of chineseQuestions) {
    assert.equal(question.prompt.en, question.prompt.zh, `${question.id}: assessed Chinese must remain unchanged across interface languages`);
    assert.equal(question.explain?.en, question.explain?.zh, `${question.id}: Chinese explanation must remain unchanged across interface languages`);
    assert.doesNotMatch(question.prompt.zh, /是因为怎样？|周一|教室|橡皮和尺/, `${question.id}: non-preferred or non-idiomatic wording`);
    assert.ok(/[？。：“”……）]$/.test(question.prompt.zh), `${question.id}: prompt needs terminal punctuation`);
  }
  assert.deepEqual(validateConstructedContent(), []);
  assert.equal(starsForSession(7, 7), 3);
  assert.equal(starsForSession(5, 7), 2);
  assert.equal(starsForSession(4, 7), 1);
  assert.equal(starsForSession(3, 7), 0);
  assert.equal(starsForSession(9, 10), 3);
  let sessions = 0;
  for (const subject of ['english', 'chinese'] as const) {
    const topics = subject === 'english' ? ENGLISH_TOPICS : CHINESE_TOPICS;
    for (const topic of topics) for (const tier of ['standard', 'advanced'] as const) {
      const seenIds: string[] = [];
      const answerPositions = new Set<number>();
      for (let i = 0; i < 6; i++) {
        const questions = sampleBank(subject, topic.id, tier, 10, makeRng(`${topic.id}:${tier}:${i}`), seenIds);
        assert.equal(questions.length, 10);
        assert.equal(new Set(questions.map((q) => q.id)).size, 10);
        const allowed = new Set(REPO_PACKS.filter((p) => p.topic === topic.id).flatMap((p) => p.questions.filter((q) => q.difficulty === tier).map((q) => `${subject}:${p.id}:${q.id}`)));
        for (const q of questions) {
          assert.ok(allowed.has(q.id), `Wrong difficulty/subject: ${q.id}`);
          answerPositions.add(q.choices!.indexOf(q.answer));
          if (i < 3) assert.ok(!seenIds.includes(q.id), `${q.id}: repeated before 30-item pool exhausted`);
        }
        seenIds.push(...questions.map((q) => q.id));
        sessions++;
      }
      assert.equal(answerPositions.size, 4, 'All answer positions should be reachable');
    }
  }
  for (const generator of MATH_GENERATORS) for (const difficulty of ['standard', 'advanced'] as const) for (let i = 0; i < 20; i++) {
    const questions = generateSession(generator.meta.id, difficulty, `session-check-${i}`);
    assert.equal(questions.length, 10);
    assert.equal(new Set(questions.map(questionFingerprint)).size, 10);
    assert.deepEqual(questions, generateSession(generator.meta.id, difficulty, `session-check-${i}`));
    sessions++;
  }
  for (let day = 1; day <= 31; day++) {
    const date = `2026-10-${String(day).padStart(2, '0')}`;
    // One page per subject each day: 10 questions, all from that subject, the same on every device.
    const own = { math: MATH_GENERATORS.map((g) => g.meta.id), english: ENGLISH_TOPICS.map((t) => t.id), chinese: CHINESE_TOPICS.map((t) => t.id) };
    for (const subject of ['math', 'english', 'chinese'] as const) {
      const daily = generateDailySession(subject, date);
      assert.deepEqual(daily, generateDailySession(subject, date));
      // The page ignores the chosen level and the session seed.
      if (day === 1) assert.deepEqual(generateSession(`daily-${subject}`, 'advanced', 'ignored'), generateDailySession(subject));
      assert.equal(daily.length, 10);
      assert.ok(daily.every((q) => own[subject].includes(q.topic)), `daily page for ${subject} left its subject`);
      assert.ok(daily.every((q) => q.difficulty === 'standard'));
      assert.equal(new Set(daily.map(questionFingerprint)).size, 10);
    }
  }
  for (const difficulty of ['standard', 'advanced'] as const) {
    const mixed = generateSession(MIXED_TOPIC_ID, difficulty, `three-subject-mixed-${difficulty}`);
    assert.equal(mixed.length, 10);
    assert.equal(mixed.filter((q) => MATH_GENERATORS.some((generator) => generator.meta.id === q.topic)).length, 4);
    assert.equal(mixed.filter((q) => ENGLISH_TOPICS.some((topic) => topic.id === q.topic)).length, 3);
    assert.equal(mixed.filter((q) => CHINESE_TOPICS.some((topic) => topic.id === q.topic)).length, 3);
    assert.ok(mixed.every((question) => question.difficulty === difficulty));
  }
  // Mixed practice started from a book stays in that book.
  for (const subject of ['math', 'english', 'chinese'] as const) for (const difficulty of ['standard', 'advanced'] as const) for (let seed = 0; seed < 20; seed++) {
    const own = generateSession(mixedTopicFor(subject), difficulty, `book-mixed:${subject}:${difficulty}:${seed}`);
    assert.equal(own.length, 10);
    assert.ok(own.every((q) => topicSubject(q.topic) === subject), `mixed practice for ${subject} left its book`);
    assert.ok(new Set(own.map((q) => q.topic)).size >= 2, `mixed practice for ${subject} used one topic only`);
    assert.equal(topicSubject(mixedTopicFor(subject)), subject);
  }
  for (const subject of ['math', 'english', 'chinese'] as const) for (const difficulty of ['standard', 'advanced'] as const) {
    for (let seed = 0; seed < 20; seed++) {
      const paper = generateAssessmentPaper(subject, difficulty, `assessment:${subject}:${difficulty}:${seed}`);
      assert.equal(paper.length, ASSESSMENT_QUESTION_COUNT);
      assert.deepEqual(validateAssessmentPaper(paper, subject, difficulty), []);
      assert.deepEqual(paper, generateAssessmentPaper(subject, difficulty, `assessment:${subject}:${difficulty}:${seed}`));
      const perfect = markAssessment(paper, paper.map((question) => question.answer), difficulty);
      assert.equal(perfect.correct, ASSESSMENT_QUESTION_COUNT);
      assert.equal(perfect.bestStreak, ASSESSMENT_QUESTION_COUNT);
      const blank = markAssessment(paper, [], difficulty);
      assert.equal(blank.correct, 0);
      assert.equal(blank.bestStreak, 0);
      assert.ok(blank.answers.every((answer) => answer.scored && answer.givenAnswer === ''));
      const progressed = applyAssessmentProgress(emptyState(), perfect.answers, 1_000);
      assert.equal(Object.values(progressed.perTopic).reduce((sum, topic) => sum + topic.attempts, 0), ASSESSMENT_QUESTION_COUNT);
      assert.equal(Object.values(progressed.perTopic).reduce((sum, topic) => sum + topic.correct, 0), ASSESSMENT_QUESTION_COUNT);
      assert.ok(Object.values(progressed.perTopic).every((topic) => topic.stars === 0 && topic.bestStreak === 0), 'Assessment must not award topic mastery from small paper groups');
      const missed = applyAssessmentProgress(emptyState(), blank.answers, 1_000);
      assert.equal(Object.values(missed.reviewSkills ?? {}).reduce((sum, skill) => sum + skill.misses, 0), ASSESSMENT_QUESTION_COUNT);
      if (subject !== 'math') assert.ok(paper.every((question) => !assessmentSourceId(question.id).includes('-assessment-')));
      const zeroQuestion: Question = { ...paper[0], kind: 'numeric', choices: undefined, answer: '0' };
      assert.equal(markAssessment([zeroQuestion], [''], difficulty).correct, 0, 'A blank numeric response must not equal zero');
    }
  }
  for (const topic of CONSTRUCTED_TOPICS) for (const difficulty of ['standard', 'advanced'] as const) {
    const one = generateSession(topic.id, difficulty, `studio:${topic.id}:${difficulty}:1`);
    const two = generateSession(topic.id, difficulty, `studio:${topic.id}:${difficulty}:2`);
    for (const questions of [one, two]) {
      assert.equal(questions.length, 10);
      assert.equal(questions.filter((question) => question.kind === 'self-check').length, 3);
      assert.equal(questions.filter((question) => question.kind !== 'self-check').length, 7);
      assert.equal(new Set(questions.map((question) => question.id)).size, 10);
      for (const question of questions.filter((item) => item.kind === 'self-check')) {
        assert.ok(question.selfReview && question.selfReview.criteria.length >= 3);
        assert.ok(question.selfReview.criteria.every((criterion) => criterion.en.trim() && criterion.zh.trim()));
      }
      const records = questions.map((question): AnswerRecord => ({ question, givenAnswer: question.answer, correct: true, scored: question.kind !== 'self-check', difficulty }));
      assert.equal(scoredSessionAnswers(records).length, 7, 'Self-checks must be excluded from objective score calculations');
      // A skipped self-check (empty draft, correct=false) must stay out of both the
      // score and the weak-area queue, exactly as App.tsx pipes a finished session.
      const skipped = records.map((record, index) => record.question.kind === 'self-check'
        ? { ...record, givenAnswer: '', correct: false }
        : { ...record, correct: index !== 0 });
      const scoredSkipped = scoredSessionAnswers(skipped);
      assert.equal(scoredSkipped.length, 7, 'Skipped self-checks must stay out of the score');
      const queue = applyReviewProgress(emptyState(), scoredSkipped, false).reviewSkills ?? {};
      assert.ok(
        Object.values(queue).every((skill) => !CONSTRUCTED_TOPICS.some((studio) => studio.id === skill.topicId)),
        'Skipped self-checks must not seed the weak-area queue',
      );
      assert.ok(scoredSessionAnswers(records).every((record) => record.question.kind !== 'self-check'));
    }
    const promptById = new Map(one.filter((question) => question.kind === 'self-check').map((question) => [question.id, question.prompt]));
    for (const question of two.filter((item) => item.kind === 'self-check')) {
      const earlier = promptById.get(question.id);
      if (earlier) assert.deepEqual(question.prompt, earlier, `${question.id}: stable id changed prompt`);
    }
    assert.ok(new Set([...one, ...two].filter((question) => question.kind === 'self-check').map((question) => normalizeText(question.prompt.en))).size >= 3);
  }

  for (const topic of ['data', 'space'] as const) {
    let visualCount = 0;
    // Both tiers: the widest angles and finest clock times are advanced-only.
    for (const tier of ['standard', 'advanced'] as const)
    for (let seed = 0; seed < 100; seed++) for (const question of generateSession(topic, tier, `visual:${topic}:${tier}:${seed}`)) {
      // Every composite shape comes with its diagram; a question about one polygon needs none.
      if (topic === 'space') assert.equal(Boolean(question.visual), /^sp-(perimeter|area|volume)-/.test(question.id), `${question.id}: composite shapes need a diagram`);
      if (!question.visual) continue;
      visualCount++;
      if (question.visual.type === 'diagram') {
        assert.ok(question.visual.faces.length > 0 && question.visual.texts.length > 0, `${question.id}: empty diagram`);
        // Each length in the diagram is one the question states.
        for (const item of question.visual.texts) assert.ok(question.prompt.en.includes(item.text), `${question.id}: diagram label ${item.text} is not in the question`);
      }
      assert.ok(question.visual.label.en.trim() && question.visual.label.zh.trim());
      if (question.kind === 'mcq') {
        assert.equal(question.choices?.length, 4);
        assert.equal(new Set(question.choices).size, 4);
        assert.ok(question.choices.includes(question.answer));
      }
      // An out-of-viewBox coordinate is clipped silently in the browser.
      const geometry = visualGeometry(question.visual);
      for (const point of geometry.points) {
        assert.ok(
          point.x >= 0 && point.x <= geometry.width && point.y >= 0 && point.y <= geometry.height,
          `${question.id}: ${question.visual.type} draws (${point.x.toFixed(1)}, ${point.y.toFixed(1)}) outside its ${geometry.width}x${geometry.height} viewBox`,
        );
      }
    }
    assert.ok(visualCount > 50, `${topic}: visual generator was not exercised enough`);
  }
  const good = structuredClone(REPO_PACKS[0]);
  for (const mutate of [
    (p: typeof good) => { p.questions[0].choices[1] = ` ${p.questions[0].choices[0]} `; },
    (p: typeof good) => { p.questions[0].explain = undefined; },
    (p: typeof good) => { p.questions[1].prompt = p.questions[0].prompt; },
    (p: typeof good) => { p.questions = p.questions.slice(0, 5); },
    (p: typeof good) => { p.topic = 'daily'; },
    (p: typeof good) => { p.version = 0; },
    (p: typeof good) => { p.subject = 'chinese'; },
  ]) {
    const malformed = structuredClone(good);
    mutate(malformed);
    assert.equal(validatePack(malformed).ok, false);
  }
  assert.equal(mergePacks([good], [{ ...good, version: good.version - 1 }])[0].version, good.version);
  assert.equal(mergePacks([good], [{ ...good, subject: 'chinese' }])[0].subject, 'english');
  assert.equal(mergePacks([good], [{ ...good, version: good.version + 1 }])[0].version, good.version + 1);

  const reviewNow = Date.UTC(2026, 8, 5);
  const reviewState: EduState = emptyState();
  const missedQuestion = generateSession('fractions', 'standard', 'review-miss')[0];
  const missed: AnswerRecord = { question: missedQuestion, givenAnswer: 'wrong', correct: false, difficulty: 'standard' };
  const queued = applyReviewProgress(reviewState, [missed], false, reviewNow);
  const due = getDueReviewSkills(queued, reviewNow);
  assert.equal(due.length, 1);
  assert.equal(due[0].topicId, 'fractions');
  const reviewQuestions = generateReviewSession(due, 10, 'review-session');
  assert.equal(reviewQuestions.length, 10);
  assert.ok(reviewQuestions.every((question) => question.topic === 'fractions' && question.difficulty === 'standard'));
  const correctReview = reviewQuestions.map((question): AnswerRecord => ({ question, givenAnswer: question.answer, correct: true, difficulty: 'standard' }));
  const stageOne = applyReviewProgress(queued, correctReview, true, reviewNow);
  assert.equal(Object.values(stageOne.reviewSkills ?? {})[0].stage, 1);
  assert.equal(getDueReviewSkills(stageOne, reviewNow).length, 0);
  const stageOneDue = Object.values(stageOne.reviewSkills ?? {})[0].nextReviewAt;
  const stageTwo = applyReviewProgress(stageOne, correctReview, true, stageOneDue);
  assert.equal(Object.values(stageTwo.reviewSkills ?? {})[0].stage, 2);
  const stageTwoDue = Object.values(stageTwo.reviewSkills ?? {})[0].nextReviewAt;
  const mastered = applyReviewProgress(stageTwo, correctReview, true, stageTwoDue);
  assert.equal(Object.keys(mastered.reviewSkills ?? {}).length, 0);
  const reset = applyReviewProgress(stageTwo, [missed], true, stageTwoDue);
  assert.equal(Object.values(reset.reviewSkills ?? {})[0].stage, 0);

  let oracles = 0;
  for (const generator of MATH_GENERATORS) for (const difficulty of ['standard', 'advanced'] as const) {
    const rng = makeRng(`oracle:${generator.meta.id}:${difficulty}`);
    for (let i = 0; i < 1000; i++) if (verifyMathAnswer(generator.generate(rng, difficulty))) oracles++;
  }
  assert.ok(oracles > 5000);
  console.log(`Content integrity: ${sessions} sessions, 31 days of deterministic per-subject daily pages, malformed-pack/override regressions, ${oracles} independently evaluated maths answers passed.`);
}
