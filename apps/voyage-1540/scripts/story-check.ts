/**
 * Story checker. Run from anywhere with plain node (22.18+ strips the types):
 *
 *   node apps/voyage-1540/scripts/story-check.ts            full report
 *   node apps/voyage-1540/scripts/story-check.ts --quiet    errors and warnings only
 *   node apps/voyage-1540/scripts/story-check.ts --stories some/file.ts
 *                                                           check that module's STORIES export
 *
 * Exit code 1 when there is at least one error.
 *
 * What it proves, per hero story:
 *   - structure: ids unique, every goto/next/win/lose lands on a node, speakers and goals exist;
 *   - inside each scene every node is reachable from `start` and can reach an end;
 *   - every choice list has a choice with no condition, so the player is never left with nothing;
 *   - flags, items and officers: nothing is tested that nothing gives, and nothing is tested
 *     before something reachable could have given it (fixed point over scenes and nodes);
 *   - whole-story walk: thousands of seeded random playthroughs, in several moods (skip every
 *     optional scene, lose every fight, be broke at every choice), must all reach the next chapter,
 *     and between them must play every scene, node and choice at least once;
 *   - it lists every port, place, officer, item, good, site, ship and nation the story refers to,
 *     compares the list with the story's own `needs` table, and with src/data/ when that exists.
 *
 * What it does not prove: that the sim can actually satisfy "world" conditions (gold, cargo, date,
 * clock, visited, fame, standing). In triggers those are assumed to be reachable by playing, and
 * they are listed so that somebody can check them by hand.
 */
import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MOODS, NARRATOR, TEACH_TOPICS } from '../src/story/types.ts';
import type { Choice, Cond, Effect, HeroStory, Node, Scene } from '../src/story/types.ts';

const QUIET = process.argv.includes('--quiet');
/** --stories <file>: check another module's STORIES export instead (used to test the checker itself). */
const storiesArg = process.argv.indexOf('--stories');
const storiesFile = storiesArg > 0 ? pathToFileURL(resolve(process.argv[storiesArg + 1])).href : new URL('../src/story/index.ts', import.meta.url).href;
const { STORIES } = await import(storiesFile) as { STORIES: HeroStory[] };

const LINE_MAX = 56;
const CHOICE_MAX = 22;
const HINT_MAX = 18;
const MUST_TEACH = ['trade', 'sail', 'hire', 'battle', 'duel', 'search'];
const RUNS = { noOptional: 600, everything: 2400, loser: 400, broke: 400 };

const errors: string[] = [];
const warnings: string[] = [];
const err = (s: string) => { errors.push(s); };
const warn = (s: string) => { warnings.push(s); };
const say = (s = '') => { if (!QUIET) console.log(s); };

// --- small seeded rng (same family as sim/rng.ts, kept local so the checker has no sim import) --
function rngOf(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- helpers over the format --------------------------------------------------------------------
type Fight = Extract<Effect, { k: 'battle' | 'duel' }>;
const fightOf = (n: Node): Fight | undefined =>
  n.effects?.find((e): e is Fight => e.k === 'battle' || e.k === 'duel');

function exitsOf(n: Node): string[] {
  const f = fightOf(n);
  if (f) return [f.win, f.lose, ...(f.k === 'battle' && f.draw ? [f.draw] : [])];
  const out = (n.branch ?? []).map(b => b.goto);
  if (n.choices) out.push(...n.choices.map(c => c.goto));
  if (n.next) out.push(n.next);
  return out;
}
/** A node with branches but no fallback ends the scene when no branch holds. */
const isEnd = (n: Node) => !fightOf(n) && !n.choices && !n.next;

function walkConds(list: Cond[] | undefined, f: (c: Cond, negated: boolean) => void, negated = false) {
  for (const c of list ?? []) {
    if (c.k === 'any') walkConds(c.of, f, negated);
    else if (c.k === 'not') walkConds([c.of], f, !negated);
    else f(c, negated);
  }
}
const WORLD = new Set(['gold', 'cargo', 'fame', 'standing', 'date', 'clock', 'visited', 'at', 'ship', 'flagship', 'fleet', 'since']);

function describe(c: Cond): string {
  switch (c.k) {
    case 'gold': return `gold >= ${c.min}`;
    case 'cargo': return `cargo ${c.good} >= ${c.min}`;
    case 'fame': return `fame ${c.track} >= ${c.min}`;
    case 'standing': return `standing ${c.nation} >= ${c.min}`;
    case 'date': return `date${c.from ? ' from ' + c.from.join('-') : ''}${c.before ? ' before ' + c.before.join('-') : ''}`;
    case 'clock': return `clock ${c.from}-${c.to}`;
    case 'visited': return `visited ${c.port}`;
    case 'at': return `at ${c.port}`;
    case 'ship': return `ship ${c.tag}`;
    case 'flagship': return `flagship ${c.tag}`;
    case 'fleet': return `fleet >= ${c.min}`;
    case 'since': return `${c.days} days since ${c.scene}`;
    case 'found': return `found ${c.site}`;
    default: return c.k;
  }
}

// --- tri-state evaluation -----------------------------------------------------------------------
interface Walk {
  flags: Map<string, number>; items: Set<string>; officers: Set<string>; seen: Set<string>;
  revealed: Set<string>; goals: Map<string, number>; chapter: number; trace: string[];
}
type Tri = true | false | 'world';

function evalOne(c: Cond, w: Walk): Tri {
  switch (c.k) {
    case 'flag': {
      const have = w.flags.get(c.id) ?? 0, v = c.v ?? 1, op = c.op ?? '>=';
      return op === '>=' ? have >= v : op === '<=' ? have <= v : op === '==' ? have === v : have !== v;
    }
    case 'item': return w.items.has(c.id) === (c.has ?? true);
    case 'officer': return w.officers.has(c.id) === (c.has ?? true);
    case 'seen': return w.seen.has(c.scene) === (c.is ?? true);
    case 'since': return w.seen.has(c.scene) ? 'world' : false;
    case 'found': return w.revealed.has(c.site) ? 'world' : false;
    case 'any': {
      let world = false;
      for (const x of c.of) { const r = evalOne(x, w); if (r === true) return true; if (r === 'world') world = true; }
      return world ? 'world' : false;
    }
    case 'not': { const r = evalOne(c.of, w); return r === 'world' ? 'world' : !r; }
    default: return 'world';
  }
}
function evalAll(list: Cond[] | undefined, w: Walk): Tri {
  let world = false;
  for (const c of list ?? []) { const r = evalOne(c, w); if (r === false) return false; if (r === 'world') world = true; }
  return world ? 'world' : true;
}

function apply(e: Effect, w: Walk) {
  switch (e.k) {
    case 'flag': w.flags.set(e.id, e.add !== undefined ? (w.flags.get(e.id) ?? 0) + e.add : (e.set ?? 1)); break;
    case 'item': if (e.take) w.items.delete(e.id); else w.items.add(e.id); break;
    case 'officer': if (e.leave) w.officers.delete(e.id); else w.officers.add(e.id); break;
    case 'reveal': w.revealed.add(e.site); break;
    case 'goal': w.goals.set(e.id, 1); break;
    case 'goalDone': w.goals.set(e.id, 2); break;
    case 'chapter': w.chapter = e.to; break;
    default: break;
  }
}

// --- one story ----------------------------------------------------------------------------------
async function check(story: HeroStory) {
  const H = story.hero;
  const E = (s: string) => err(`[${H}] ${s}`);
  const W = (s: string) => warn(`[${H}] ${s}`);
  const scenes = new Map<string, Scene>();
  for (const s of story.scenes) {
    if (scenes.has(s.id)) E(`scene id used twice: ${s.id}`);
    scenes.set(s.id, s);
  }
  const speakers = new Set(story.cast.map(c => c.id));
  const flagDocs = new Map(story.flags.map(f => [f.id, f]));
  const goalDocs = new Set(story.goals.map(g => g.id));
  const chapterNs = new Set(story.chapters.map(c => c.n));
  if (speakers.size !== story.cast.length) E('speaker id used twice in cast');
  if (flagDocs.size !== story.flags.length) E('flag id used twice in the flag table');
  if (speakers.has(NARRATOR)) E(`"${NARRATOR}" is reserved and must not be in the cast`);

  // references gathered while walking the data
  const ports = new Map<string, Set<string>>();
  const port = (id: string, place?: string) => { if (!ports.has(id)) ports.set(id, new Set()); if (place) ports.get(id)!.add(place); };
  const ref = { officers: new Set<string>(), items: new Set<string>(), goods: new Set<string>(), sites: new Set<string>(),
    ships: new Set<string>(), nations: new Set<string>(), battles: new Set<string>(), duels: new Set<string>() };
  const flagReads = new Map<string, string[]>(), flagSets = new Map<string, string[]>();
  const itemGives = new Set<string>(story.opening.items), itemReads = new Map<string, string[]>();
  const officerJoins = new Set<string>(), officerReads = new Map<string, string[]>();
  const goalOpen = new Set<string>(), goalDone = new Set<string>();
  const taught = new Set<string>();
  const spoken = new Map<string, number>();
  const worldInTriggers: string[] = [];
  const push = (m: Map<string, string[]>, k: string, at: string) => { if (!m.has(k)) m.set(k, []); m.get(k)!.push(at); };
  let lineCount = 0, charCount = 0, choiceCount = 0, branchCount = 0, nodeCount = 0;

  for (const i of story.opening.items) ref.items.add(i);
  ref.ships.add(story.opening.ship.def);
  port(story.opening.port, 'dock');

  const noteConds = (list: Cond[] | undefined, at: string, inTrigger: boolean, mandatory: boolean) => walkConds(list, (c, negated) => {
    switch (c.k) {
      case 'flag': push(flagReads, c.id, at); break;
      case 'item': ref.items.add(c.id); push(itemReads, c.id, at); break;
      case 'officer': ref.officers.add(c.id); push(officerReads, c.id, at); break;
      case 'cargo': ref.goods.add(c.good); break;
      case 'standing': ref.nations.add(c.nation); break;
      case 'visited': port(c.port); break;
      case 'found': ref.sites.add(c.site); break;
      case 'since': if (!scenes.has(c.scene)) E(`${at}: condition names unknown scene ${c.scene}`); break;
      case 'seen': if (!scenes.has(c.scene)) E(`${at}: condition names unknown scene ${c.scene}`); break;
      case 'date': if (inTrigger && mandatory && (negated ? c.from : c.before)) W(`${at}: a main-line scene has a deadline (${describe(c)}); missing it would strand the player`); break;
      case 'clock': if (c.from < 0 || c.from > 23 || c.to < 0 || c.to > 24) E(`${at}: clock hours out of range`); break;
      default: break;
    }
    if (inTrigger && WORLD.has(c.k)) worldInTriggers.push(`${at}: ${negated ? 'not ' : ''}${describe(c)}`);
  });

  const noteEffects = (list: Effect[] | undefined, at: string, sc: Scene, nodeIds: Set<string>, onNode: Node | null) => {
    (list ?? []).forEach((e, i) => {
      switch (e.k) {
        case 'flag':
          push(flagSets, e.id, at);
          if (e.set !== undefined && e.add !== undefined) E(`${at}: flag ${e.id} has both set and add`);
          break;
        case 'item': ref.items.add(e.id); if (!e.take) itemGives.add(e.id); break;
        case 'officer': ref.officers.add(e.id); if (!e.leave) officerJoins.add(e.id); break;
        case 'loyalty': ref.officers.add(e.id); break;
        case 'standing': ref.nations.add(e.nation); break;
        case 'cargo': ref.goods.add(e.good); break;
        case 'trust': ref.goods.add(e.good); break;
        case 'until': if (!Number.isInteger(e.month) || e.month < 1 || e.month > 12) E(`${at}: no month ${e.month}`); if (e.year !== undefined && (e.year < 1540 || e.year > 1550)) E(`${at}: year ${e.year} is outside the story`); if (sc.trigger.where.k === 'sea' || sc.trigger.where.k === 'site') E(`${at}: waiting for a month needs a port`); break;
        case 'ship': ref.ships.add(e.def); break;
        case 'reveal': ref.sites.add(e.site); break;
        case 'goal': goalOpen.add(e.id); if (!goalDocs.has(e.id)) E(`${at}: goal ${e.id} is not in the goal table`); break;
        case 'goalDone': goalDone.add(e.id); if (!goalDocs.has(e.id)) E(`${at}: goal ${e.id} is not in the goal table`); break;
        case 'teach': taught.add(e.topic); if (!TEACH_TOPICS.includes(e.topic)) E(`${at}: unknown teach topic ${e.topic}`); break;
        case 'chapter': if (!chapterNs.has(e.to) && e.to !== story.writtenThrough + 1) E(`${at}: chapter ${e.to} is not declared`); break;
        case 'battle': case 'duel': {
          if (!onNode) { E(`${at}: a ${e.k} cannot start from a choice; put it on the node the choice goes to`); break; }
          if (i !== list!.length - 1) E(`${at}: ${e.k} must be the last effect of its node`);
          if (onNode.next || onNode.choices) E(`${at}: a node with a ${e.k} must not also have next or choices`);
          for (const t of [e.win, e.lose, ...(e.k === 'battle' && e.draw ? [e.draw] : [])]) if (!nodeIds.has(t)) E(`${at}: ${e.k} leads to unknown node ${t}`);
          if (e.k === 'battle') {
            ref.battles.add(e.setup.id);
            for (const s of e.setup.enemy) ref.ships.add(s.ship);
            for (const s of e.setup.allies ?? []) { ref.ships.add(s.ship); noteConds(s.if, `${at} ally ${s.name}`, false, false); }
            if ((e.setup.allies ?? []).length > 5) E(`${at}: more than five allies`);
            if (e.setup.enemy.length === 0) E(`${at}: battle with no enemy`);
          } else {
            ref.duels.add(e.setup.id);
            if (!speakers.has(e.setup.foe)) E(`${at}: duel foe ${e.setup.foe} is not in the cast`);
            if (e.setup.weapon) ref.items.add(e.setup.weapon);
          }
          break;
        }
        default: break;
      }
    });
    if (sc.repeat && (list ?? []).some(e => e.k !== 'hours')) E(`${at}: a repeat scene may only spend hours`);
  };

  const textLint = (text: string, at: string, max: number, what: string) => {
    const n = [...text].length;
    if (n === 0) E(`${at}: empty ${what}`);
    if (n > max) W(`${at}: ${what} is ${n} characters (limit ${max}): ${text.slice(0, 16)}…`);
    for (const [, tag] of text.matchAll(/\{(\w+)\}/g)) if (tag !== 'ship' && !JSON.stringify(story.scenes).includes(`"tag":"${tag}"`)) E(`${at}: {${tag}} names no ship the story gives`);
    if (/[,;:?!]/.test(text.replace(/\{\w+\}/g, ''))) W(`${at}: half-width punctuation in ${what}: ${text.slice(0, 20)}`);
    if (/\.\.\./.test(text) || /…(?!…)(?<!……)/.test(text)) W(`${at}: use a full …… ellipsis: ${text.slice(0, 20)}`);
    if (/["']/.test(text)) W(`${at}: straight quote in ${what}`);
    if (/\p{Extended_Pictographic}/u.test(text)) E(`${at}: emoji in ${what}`);
  };

  for (const sc of story.scenes) {
    const at0 = sc.id;
    if (sc.hero !== H) E(`${at0}: hero is ${sc.hero}`);
    if (!chapterNs.has(sc.chapter)) E(`${at0}: chapter ${sc.chapter} is not declared`);
    if (sc.chapter > story.writtenThrough) E(`${at0}: chapter ${sc.chapter} is beyond writtenThrough`);
    const t = sc.trigger.where;
    if (t.k === 'port') port(t.port, t.place ?? 'dock');
    if (t.k === 'sea') { port(t.near); if (t.within <= 0) E(`${at0}: sea trigger needs a positive distance`); }
    if (t.k === 'site') ref.sites.add(t.site);
    if (t.k === 'after' && !scenes.has(t.scene)) E(`${at0}: trigger names unknown scene ${t.scene}`);
    noteConds(sc.trigger.when, `${at0} trigger`, true, !sc.optional);

    const nodes = new Map<string, Node>();
    for (const n of sc.nodes) { if (nodes.has(n.id)) E(`${at0}: node id used twice: ${n.id}`); nodes.set(n.id, n); }
    const ids = new Set(nodes.keys());
    if (!nodes.has(sc.start)) { E(`${at0}: start node ${sc.start} does not exist`); continue; }
    nodeCount += sc.nodes.length;

    for (const n of sc.nodes) {
      const at = `${sc.id}/${n.id}`;
      if (n.lines.length === 0 && !n.effects?.length) E(`${at}: node has neither lines nor effects`);
      for (const l of n.lines) {
        lineCount++; charCount += [...l.text].length;
        spoken.set(l.who, (spoken.get(l.who) ?? 0) + 1);
        if (l.who !== NARRATOR && !speakers.has(l.who)) E(`${at}: speaker ${l.who} is not in the cast`);
        if (l.mood && !MOODS.includes(l.mood)) E(`${at}: unknown mood ${l.mood}`);
        textLint(l.text, at, LINE_MAX, 'line');
      }
      noteEffects(n.effects, at, sc, ids, n);
      if (n.next && n.choices) E(`${at}: node has both next and choices`);
      (n.branch ?? []).forEach((b, i) => {
        branchCount++;
        if (fightOf(n)) E(`${at}: a node with a battle or duel must not also branch`);
        if (!nodes.has(b.goto)) E(`${at} branch ${i + 1}: goto leads to unknown node ${b.goto}`);
        if (b.if.length === 0) E(`${at} branch ${i + 1}: a branch needs a condition; use next instead`);
        noteConds(b.if, `${at} branch ${i + 1}`, false, false);
      });
      if (n.next && !nodes.has(n.next)) E(`${at}: next leads to unknown node ${n.next}`);
      if (n.choices) {
        if (n.choices.length < 2) W(`${at}: a choice list with one entry is not a choice`);
        if (!n.choices.some(c => !c.if?.length)) E(`${at}: every choice is conditional; the player could be left with none`);
        n.choices.forEach((c: Choice, i) => {
          choiceCount++;
          const atc = `${at} choice ${i + 1}`;
          textLint(c.text, atc, CHOICE_MAX, 'choice');
          if (c.hint) textLint(c.hint, atc, HINT_MAX, 'hint');
          if (!nodes.has(c.goto)) E(`${atc}: goto leads to unknown node ${c.goto}`);
          noteConds(c.if, atc, false, false);
          noteEffects(c.effects, atc, sc, ids, null);
        });
      }
    }

    // inside the scene: reachable from start, and able to reach an end
    const fromStart = new Set<string>([sc.start]);
    for (const q = [sc.start]; q.length;) for (const x of exitsOf(nodes.get(q.pop()!)!)) if (nodes.has(x) && !fromStart.has(x)) { fromStart.add(x); q.push(x); }
    for (const n of sc.nodes) if (!fromStart.has(n.id)) E(`${sc.id}/${n.id}: node cannot be reached from ${sc.start}`);
    const canEnd = new Set(sc.nodes.filter(isEnd).map(n => n.id));
    if (canEnd.size === 0) E(`${sc.id}: scene has no ending node`);
    for (let grew = true; grew;) {
      grew = false;
      for (const n of sc.nodes) if (!canEnd.has(n.id) && exitsOf(n).some(x => canEnd.has(x))) { canEnd.add(n.id); grew = true; }
    }
    for (const n of sc.nodes) if (!canEnd.has(n.id)) E(`${sc.id}/${n.id}: no way from here to the end of the scene`);
  }

  // --- tables against use ------------------------------------------------------------------------
  for (const [id, at] of flagReads) {
    if (!flagDocs.has(id)) E(`flag ${id} is read (${at[0]}) but missing from the flag table`);
    if (!flagSets.has(id)) E(`flag ${id} is read (${at[0]}) but nothing ever sets it`);
  }
  for (const [id, at] of flagSets) {
    if (!flagDocs.has(id)) E(`flag ${id} is set (${at[0]}) but missing from the flag table`);
    if (!flagReads.has(id) && !flagDocs.get(id)?.carries) W(`flag ${id} is set (${at[0]}) but never read; mark it carries if a later chapter needs it`);
  }
  for (const id of flagDocs.keys()) if (!flagSets.has(id) && !flagReads.has(id)) W(`flag ${id} is in the table but unused`);
  for (const [id, at] of itemReads) if (!itemGives.has(id)) E(`item ${id} is tested (${at[0]}) but the story never gives it`);
  for (const [id, at] of officerReads) if (!officerJoins.has(id)) E(`officer ${id} is tested (${at[0]}) but never joins`);
  for (const g of goalOpen) if (!goalDone.has(g)) E(`goal ${g} is opened but never closed`);
  for (const g of goalDone) if (!goalOpen.has(g)) E(`goal ${g} is closed but never opened`);
  for (const g of goalDocs) if (!goalOpen.has(g)) W(`goal ${g} is in the table but never opened`);
  for (const s of speakers) if (!spoken.has(s)) W(`speaker ${s} is in the cast but has no lines`);
  for (const c of story.cast) if (c.officer) ref.officers.add(c.officer);
  for (const t of MUST_TEACH) if (!taught.has(t)) E(`nothing in the story teaches "${t}"`);
  const starts = story.scenes.filter(s => s.trigger.where.k === 'start');
  if (starts.length !== 1) E(`expected exactly one scene with a start trigger, found ${starts.length}`);

  // --- fixed point: what could ever be given, and so what could ever be reached -------------------
  const may = { flags: new Set<string>(), items: new Set(story.opening.items), officers: new Set<string>(), seen: new Set<string>(), revealed: new Set<string>(), chapters: new Set([0]) };
  const okStatic = (list: Cond[] | undefined): boolean => (list ?? []).every(function ok(c: Cond): boolean {
    switch (c.k) {
      case 'flag': { const op = c.op ?? '>=', v = c.v ?? 1; return (op === '>=' && v <= 0) || op === '<=' || op === '!=' || (op === '==' && v === 0) || may.flags.has(c.id); }
      case 'item': return c.has === false || may.items.has(c.id);
      case 'officer': return c.has === false || may.officers.has(c.id);
      case 'seen': return c.is === false || may.seen.has(c.scene);
      case 'found': return may.revealed.has(c.site);
      case 'any': return c.of.some(ok);
      default: return true; // 'not' and world conditions: assumed satisfiable
    }
  });
  const reachScene = new Set<string>(), reachNode = new Set<string>(), reachChoice = new Set<string>();
  const give = (list: Effect[] | undefined) => { for (const e of list ?? []) {
    if (e.k === 'flag') may.flags.add(e.id);
    if (e.k === 'item' && !e.take) may.items.add(e.id);
    if (e.k === 'officer' && !e.leave) may.officers.add(e.id);
    if (e.k === 'reveal') may.revealed.add(e.site);
    if (e.k === 'chapter') may.chapters.add(e.to);
  } };
  for (let grew = true; grew;) {
    grew = false;
    for (const sc of story.scenes) {
      const t = sc.trigger.where;
      const whereOk = t.k === 'after' ? may.seen.has(t.scene) : t.k === 'site' ? may.revealed.has(t.site) : true;
      if (!may.chapters.has(sc.chapter) || !whereOk || !okStatic(sc.trigger.when)) continue;
      if (!reachScene.has(sc.id)) { reachScene.add(sc.id); may.seen.add(sc.id); grew = true; }
      const nodes = new Map(sc.nodes.map(n => [n.id, n]));
      const visit = (id: string) => {
        const key = `${sc.id}/${id}`, n = nodes.get(id);
        if (!n) return;
        if (!reachNode.has(key)) { reachNode.add(key); grew = true; give(n.effects); }
        const f = fightOf(n);
        const outs: string[] = f ? [f.win, f.lose, ...(f.k === 'battle' && f.draw ? [f.draw] : [])] : n.next ? [n.next] : [];
        n.branch?.forEach((b, i) => {
          if (!okStatic(b.if)) return;
          reachChoice.add(`${key}>${i}`);
          outs.push(b.goto);
        });
        n.choices?.forEach((c, i) => {
          if (!okStatic(c.if)) return;
          const ck = `${key}#${i}`;
          if (!reachChoice.has(ck)) { reachChoice.add(ck); grew = true; give(c.effects); }
          outs.push(c.goto);
        });
        for (const o of outs) if (!reachNode.has(`${sc.id}/${o}`)) visit(o);
      };
      visit(sc.start);
    }
  }
  for (const sc of story.scenes) {
    if (!reachScene.has(sc.id)) {
      const why: string[] = [];
      walkConds(sc.trigger.when, c => {
        if (c.k === 'flag' && !may.flags.has(c.id)) why.push(`flag ${c.id} is read before anything reachable sets it`);
        if (c.k === 'item' && !may.items.has(c.id)) why.push(`item ${c.id} is never given by then`);
        if (c.k === 'officer' && !may.officers.has(c.id)) why.push(`officer ${c.id} never joins by then`);
        if (c.k === 'seen' && !may.seen.has(c.scene)) why.push(`scene ${c.scene} cannot be played first`);
        if (c.k === 'found' && !may.revealed.has(c.site)) why.push(`site ${c.site} is never revealed`);
      });
      if (!may.chapters.has(sc.chapter)) why.push(`chapter ${sc.chapter} is never entered`);
      E(`${sc.id}: scene can never be reached${why.length ? ' (' + why.join('; ') + ')' : ''}`);
      continue;
    }
    for (const n of sc.nodes) {
      if (!reachNode.has(`${sc.id}/${n.id}`)) E(`${sc.id}/${n.id}: node can never be reached (its choices test something nothing gives in time)`);
      n.choices?.forEach((c, i) => { if (reachNode.has(`${sc.id}/${n.id}`) && !reachChoice.has(`${sc.id}/${n.id}#${i}`)) E(`${sc.id}/${n.id} choice ${i + 1}: can never be offered ("${c.text}")`); });
      n.branch?.forEach((_, i) => { if (reachNode.has(`${sc.id}/${n.id}`) && !reachChoice.has(`${sc.id}/${n.id}>${i}`)) E(`${sc.id}/${n.id} branch ${i + 1}: can never be taken`); });
    }
  }
  if (!may.chapters.has(story.writtenThrough + 1)) E(`nothing reachable moves the story to chapter ${story.writtenThrough + 1}`);

  // --- whole-story walks -----------------------------------------------------------------------
  const cover = { scenes: new Set<string>(), nodes: new Set<string>(), choices: new Set<string>() };
  const openAtEnd = new Map<string, number>();
  const deadEnds = new Map<string, string>();
  let total = 0, finished = 0, shortest = Infinity, longest = 0;
  const skipped = new Map<string, number>();
  type ModeName = keyof typeof RUNS;

  const playthrough = (mode: ModeName, seed: number) => {
    const rnd = rngOf(seed);
    const w: Walk = { flags: new Map(), items: new Set(story.opening.items), officers: new Set(), seen: new Set(), revealed: new Set(), goals: new Map(), chapter: 0, trace: [] };
    const worldInChoice = () => (mode === 'broke' ? false : rnd() < 0.5);
    const play = (sc: Scene) => {
      w.seen.add(sc.id); w.trace.push(sc.id); cover.scenes.add(sc.id);
      const nodes = new Map(sc.nodes.map(n => [n.id, n]));
      let at: string | undefined = sc.start;
      for (let steps = 0; at; steps++) {
        if (steps > 400) { E(`${sc.id}: a walk went round in circles for 400 nodes`); return; }
        const n: Node | undefined = nodes.get(at);
        if (!n) return;
        cover.nodes.add(`${sc.id}/${n.id}`);
        for (const e of n.effects ?? []) apply(e, w);
        const f = fightOf(n);
        if (f) { at = mode === 'loser' ? f.lose : rnd() < 0.5 ? f.win : f.k === 'battle' && f.draw && rnd() < 0.4 ? f.draw : f.lose; continue; }
        const bi = (n.branch ?? []).findIndex(b => { const r = evalAll(b.if, w); return r === 'world' ? worldInChoice() : r; });
        if (bi >= 0) { cover.choices.add(`${sc.id}/${n.id}>${bi}`); at = n.branch![bi].goto; continue; }
        if (n.choices) {
          const open = n.choices.map((c, i) => ({ c, i })).filter(({ c }) => { const r = evalAll(c.if, w); return r === 'world' ? worldInChoice() : r; });
          if (open.length === 0) { deadEnds.set(`${sc.id}/${n.id}`, `no choice on offer at ${sc.id}/${n.id} after ${w.trace.join(' > ')}`); return; }
          const pick = open[Math.floor(rnd() * open.length)];
          cover.choices.add(`${sc.id}/${n.id}#${pick.i}`);
          for (const e of pick.c.effects ?? []) apply(e, w);
          at = pick.c.goto; continue;
        }
        at = n.next;
      }
    };
    const eligible = (sc: Scene) => sc.chapter === w.chapter && !w.seen.has(sc.id) && evalAll(sc.trigger.when, w) !== false
      && (mode !== 'noOptional' && mode !== 'loser' || !sc.optional);
    let last: Scene | null = null;
    for (let guard = 0; guard < 500; guard++) {
      if (w.chapter > story.writtenThrough) {
        finished++; shortest = Math.min(shortest, w.trace.length); longest = Math.max(longest, w.trace.length);
        for (const [g, v] of w.goals) if (v === 1) openAtEnd.set(g, (openAtEnd.get(g) ?? 0) + 1);
        for (const s of story.scenes) if (!s.optional && !w.seen.has(s.id)) skipped.set(s.id, (skipped.get(s.id) ?? 0) + 1);
        return;
      }
      let pool: Scene[];
      if (last === null) pool = story.scenes.filter(s => s.trigger.where.k === 'start' && eligible(s));
      else {
        const prev: Scene = last;
        const chained = story.scenes.filter(s => { const t = s.trigger.where; return t.k === 'after' && t.scene === prev.id && eligible(s); });
        pool = chained.length ? chained : story.scenes.filter(s => {
          const t = s.trigger.where;
          if (t.k === 'start' || t.k === 'after') return false;
          if (t.k === 'site' && !w.revealed.has(t.site)) return false;
          return eligible(s);
        });
      }
      if (pool.length === 0) {
        const key = [...w.seen].sort().join(',');
        if (!deadEnds.has(key)) deadEnds.set(key, `mode ${mode}, seed ${seed}: nothing left to play in chapter ${w.chapter} after ${w.trace.join(' > ')}`);
        return;
      }
      const top = Math.max(...pool.map(s => s.prio ?? 0));
      const best = mode === 'everything' ? pool : pool.filter(s => (s.prio ?? 0) === top);
      last = best[Math.floor(rnd() * best.length)];
      play(last);
    }
    E(`mode ${mode}, seed ${seed}: 500 scenes played without reaching chapter ${story.writtenThrough + 1}`);
  };
  for (const mode of Object.keys(RUNS) as ModeName[]) for (let i = 0; i < RUNS[mode]; i++) { total++; playthrough(mode, 1540 * (i + 1) + mode.length); }

  for (const d of [...deadEnds.values()].slice(0, 5)) E(`dead end: ${d}`);
  if (deadEnds.size > 5) E(`... and ${deadEnds.size - 5} more distinct dead ends`);
  for (const sc of story.scenes) {
    if (!cover.scenes.has(sc.id)) { E(`${sc.id}: never played in ${total} walks`); continue; }
    for (const n of sc.nodes) {
      if (!cover.nodes.has(`${sc.id}/${n.id}`)) E(`${sc.id}/${n.id}: never visited in ${total} walks`);
      n.choices?.forEach((c, i) => { if (cover.nodes.has(`${sc.id}/${n.id}`) && !cover.choices.has(`${sc.id}/${n.id}#${i}`)) E(`${sc.id}/${n.id} choice ${i + 1}: never taken in ${total} walks ("${c.text}")`); });
      n.branch?.forEach((_, i) => { if (cover.nodes.has(`${sc.id}/${n.id}`) && !cover.choices.has(`${sc.id}/${n.id}>${i}`)) E(`${sc.id}/${n.id} branch ${i + 1}: never taken in ${total} walks`); });
    }
  }
  for (const [g, n] of openAtEnd) if (n === finished) W(`goal ${g} is still open at the end of every walk`);

  // --- needs table against what is used ------------------------------------------------------------
  const need = story.needs;
  const cmp = (what: string, used: Iterable<string>, listed: string[]) => {
    const u = new Set(used), l = new Set(listed);
    for (const x of u) if (!l.has(x)) E(`${what} ${x} is used by the story but missing from needs.${what}s`);
    for (const x of l) if (!u.has(x)) W(`${what} ${x} is in needs.${what}s but the story never uses it`);
  };
  cmp('port', ports.keys(), need.ports.map(p => p.id));
  cmp('officer', ref.officers, need.officers.map(p => p.id));
  cmp('item', ref.items, need.items.map(p => p.id));
  cmp('good', ref.goods, need.goods.map(p => p.id));
  cmp('site', ref.sites, need.sites.map(p => p.id));
  cmp('ship', ref.ships, need.ships.map(p => p.id));
  for (const p of need.ports) for (const pl of ports.get(p.id) ?? []) if (!p.places.includes(pl as never)) E(`port ${p.id}: the story uses place ${pl} but needs.ports does not list it`);

  // --- src/data, when it exists ----------------------------------------------------------------------
  const here = dirname(fileURLToPath(import.meta.url));
  const dataDir = join(here, '..', 'src', 'data');
  const defined = new Map<string, string>();
  const loaded: string[] = [];
  let files: string[] = [];
  try { files = readdirSync(dataDir).filter(f => f.endsWith('.ts') && f !== 'types.ts'); } catch { /* no data folder yet */ }
  for (const f of files) {
    try {
      const mod = await import(pathToFileURL(join(dataDir, f)).href) as Record<string, unknown>;
      loaded.push(f);
      for (const [name, value] of Object.entries(mod)) {
        const rows = Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : [];
        for (const r of rows) if (r && typeof r === 'object' && typeof (r as { id?: unknown }).id === 'string') defined.set((r as { id: string }).id, `${f}:${name}`);
      }
    } catch (e) { warn(`could not load src/data/${f}: ${(e as Error).message.split('\n')[0]}`); }
  }

  // --- report ------------------------------------------------------------------------------------
  const mandatory = story.scenes.filter(s => !s.optional).length;
  say(`== ${H} ==`);
  say(`chapters ${story.chapters.map(c => `${c.n} ${c.title}`).join(' | ')}`);
  say(`scenes ${story.scenes.length} (${mandatory} main line, ${story.scenes.length - mandatory} optional), nodes ${nodeCount}, lines ${lineCount}, choices ${choiceCount}, silent branches ${branchCount}, characters ${charCount}`);
  say(`per chapter: ${story.chapters.map(c => `ch${c.n} ${story.scenes.filter(s => s.chapter === c.n).length}`).join(', ')}`);
  say(`walks ${finished}/${total} reached chapter ${story.writtenThrough + 1}; shortest ${shortest} scenes, longest ${longest}`);
  say(`coverage: scenes ${cover.scenes.size}/${story.scenes.length}, nodes ${cover.nodes.size}/${nodeCount}, choices and branches ${cover.choices.size}/${choiceCount + branchCount}`);
  say(skipped.size ? `main-line scenes a walk finished without (hits of ${finished}): ${[...skipped].map(([s, n]) => `${s} ${n}`).join(', ')}` : 'every finished walk played every main-line scene');
  say(`flags ${flagDocs.size} (${story.flags.filter(f => f.carries).length} carry into later chapters), goals ${goalDocs.size}`);
  say(`taught: ${[...taught].join(', ')}`);
  say();
  say('lines per speaker:');
  say('  ' + [...spoken].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(', '));
  say();
  say('ids the story needs from data/ (* = already defined there):');
  const mark = (id: string) => (defined.has(id) ? `${id}*` : id);
  say(`  ports:    ${[...ports].map(([id, pl]) => `${mark(id)}[${[...pl].sort().join(',')}]`).join(' ')}`);
  say(`  officers: ${[...ref.officers].map(mark).join(' ')}`);
  say(`  items:    ${[...ref.items].map(mark).join(' ')}`);
  say(`  goods:    ${[...ref.goods].map(mark).join(' ')}`);
  say(`  sites:    ${[...ref.sites].map(mark).join(' ')}`);
  say(`  ships:    ${[...ref.ships].map(mark).join(' ')}`);
  say(`  nations:  ${[...ref.nations].join(' ')}`);
  say(`  battles:  ${[...ref.battles].join(' ')}`);
  say(`  duels:    ${[...ref.duels].join(' ')}`);
  say(`  speakers: ${story.cast.map(c => c.id).join(' ')}`);
  say(files.length ? `  src/data files loaded: ${loaded.join(', ') || 'none'}; ${defined.size} ids found` : '  src/data has no tables yet, so nothing could be cross-checked against it');
  say();
  say('world conditions in triggers (assumed reachable by playing; check by hand):');
  for (const x of worldInTriggers) say(`  ${x}`);
  say();
}

for (const story of STORIES) await check(story);

for (const w of warnings) console.log(`warning: ${w}`);
for (const e of errors) console.log(`ERROR: ${e}`);
console.log(`${STORIES.length} ${STORIES.length === 1 ? 'story' : 'stories'} checked: ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
