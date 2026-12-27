import assert from 'node:assert/strict';
import { newGame } from '../src/sim/newGame.ts';
import { advance, choose, enter, goals, holds, sceneFor, type Step } from '../src/sim/story.ts';
import type { HeroStory } from '../src/story/types.ts';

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
console.log('story engine ok');
