import assert from 'node:assert/strict';
import { newGame } from '../src/sim/newGame.ts';
import { dateOf } from '../src/sim/state.ts';
import { sell } from '../src/sim/trade.ts';
import { advance, choose, enter, goals, holds, sceneFor, type Step } from '../src/sim/story.ts';
import type { Effect, HeroStory, Scene } from '../src/story/types.ts';

const story: HeroStory = {
  hero: 'haiyue', writtenThrough: 0, chapters: [], flags: [], cast: [{ id: 'a', name: '甲', note: '' }], goals: [{ id: 'g1', text: '试' }],
  needs: { ports: [], officers: [], items: [], goods: [], sites: [], ships: [] }, opening: { port: 'yuegang', hour: 8, gold: 500, debt: 0, ship: { def: 'shachuan', name: '试' }, items: [] },
  scenes: [
    { id: 'low', hero: 'haiyue', chapter: 0, title: '', trigger: { where: { k: 'port', port: 'yuegang' } }, start: 'x', nodes: [{ id: 'x', lines: [] }] },
    { id: 'one', hero: 'haiyue', chapter: 0, title: '', prio: 5, trigger: { where: { k: 'port', port: 'yuegang' }, when: [{ k: 'gold', min: 100 }] }, start: 'n1', nodes: [
      { id: 'n1', lines: [{ who: 'a', text: '一' }, { who: 'a', text: '二' }], effects: [{ k: 'gold', add: -9999 }, { k: 'goal', id: 'g1' }], choices: [{ text: '贵', if: [{ k: 'gold', min: 1 }], goto: 'n2' }, { text: '走', goto: 'n2', effects: [{ k: 'cargo', good: 'tea', add: 99999 }] }] },
      { id: 'n2', lines: [], effects: [{ k: 'duel', setup: { id: 'd', name: '', foe: 'a', blade: 20, style: 'rash', sparring: true }, win: 'w', lose: 'l' }] },
      { id: 'w', lines: [], next: 'l' }, { id: 'l', lines: [{ who: 'narrator', text: '完' }], effects: [{ k: 'goalDone', id: 'g1' }, { k: 'chapter', to: 1 }] }] },
  ],
};
const st = newGame('haiyue', 1), m = { k: 'port', port: 'yuegang', place: 'dock' } as const;
const p = sceneFor(st, story, m)!; assert.equal(p.scene, 'one', 'priority');
let s: Step = enter(st, story, p); assert(s.k === 'show' && s.at.line === 0);
s = advance(st, story, s.at); assert(s.k === 'show' && s.at.line === 1); assert.equal(st.gold, 2000, 'effects wait for the last line');
s = advance(st, story, s.at); assert(s.k === 'choose'); assert.equal(st.gold, 0); assert.equal(s.choices.length, 1, 'locked choice hidden'); assert.equal(goals(st, story).length, 1);
s = choose(st, story, s.at, s.choices[0]); assert(s.k === 'fight'); assert(st.fleet[0].cargo[0].qty > 0 && st.fleet[0].cargo[0].qty < 260, 'cargo respects the hold');
s = enter(st, story, s.win); assert(s.k === 'show' && s.at.node === 'l');
s = advance(st, story, s.at); assert(s.k === 'end'); assert.equal(st.chapter, 1); assert.equal(goals(st, story).length, 0);
assert.equal(sceneFor(st, story, m), null, 'old chapter still offered');
st.hour = 23; assert(holds(st, { k: 'clock', from: 22, to: 4 }) && !holds(st, { k: 'clock', from: 6, to: 18 }));
assert(holds(st, { k: 'date', from: [1540, 3, 1], before: [1540, 3, 2] }) && !holds(st, { k: 'date', before: [1540, 3, 1] }));
{ // seasons, stores, cargo in trust, and conditions on the fleet and on time passed
  const t = newGame('haiyue', 2), one = (id: string, effects: Effect[]): Scene => ({ id, hero: 'haiyue', chapter: 0, title: '', trigger: { where: m }, start: 'x', nodes: [{ id: 'x', lines: [], effects }] }) as Scene;
  const tale = { ...story, scenes: [one('a', [{ k: 'cargo', good: 'pepper', add: 20 }, { k: 'trust', good: 'pepper', qty: 20 }, { k: 'stores', days: 40 }, { k: 'ship', def: 'sampan', name: '小', tag: 'little' }]), one('b', [{ k: 'until', month: 11 }, { k: 'trust', good: 'pepper', qty: 0 }])] };
  const paid = t.flags.paidHour ?? 0; enter(t, tale, { scene: 'a', node: 'x', line: 0 }); for (const k of ['water', 'food'] as const) assert(t.fleet[0][k] >= t.fleet[0].crew * 4 - 1 && t.fleet[0][k] < t.fleet[0].crew * 4 + 40, k); assert(holds(t, { k: 'fleet', min: 2 }) && !holds(t, { k: 'flagship', tag: 'little' }) && holds(t, { k: 'since', scene: 'a', days: 0 }) && !holds(t, { k: 'since', scene: 'a', days: 1 }) && !holds(t, { k: 'since', scene: 'b', days: 0 }));
  assert(!sell(t, t.fleet[0], 'pepper', 5).ok, 'cargo in trust was sold'); enter(t, tale, { scene: 'b', node: 'x', line: 0 }); const d = dateOf(t.hour); assert(d.month === 11 && d.day === 1 && d.year === 1540); enter(t, { ...tale, scenes: [one('c', [{ k: 'until', month: 3, year: 1541 }]), one('d', [{ k: 'until', month: 2, year: 1541 }])] }, { scene: 'c', node: 'x', line: 0 }); assert(dateOf(t.hour).year === 1541 && dateOf(t.hour).month === 3); const h = t.hour; enter(t, { ...tale, scenes: [one('d', [{ k: 'until', month: 2, year: 1541 }])] }, { scene: 'd', node: 'x', line: 0 }); assert(t.hour === h, 'waited for a date gone by'); assert(t.flags.paidHour - paid >= 24 * 200, 'no crew wages for a season ashore'); assert(holds(t, { k: 'since', scene: 'a', days: 200 }) && sell(t, t.fleet[0], 'pepper', 5).ok); }
console.log('story engine ok');
