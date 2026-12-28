// Can the story's battles be won with what the player has at that point? Both sides are played by the AI.
import assert from 'node:assert/strict';
import { SHIP } from '../src/data/ships.ts';
import { aiStep, duelCard } from '../src/sim/battleAi.ts';
import { answerDuel, settleDuel, type BattleState } from '../src/sim/battle.ts';
import { playRound } from '../src/sim/duel.ts';
import { closeBattle, openBattle } from '../src/sim/fight.ts';
import { newGame } from '../src/sim/newGame.ts';
import { openGame } from '../src/sim/story.ts';
import { STORIES } from '../src/story/index.ts';
import type { BattleSetup } from '../src/story/types.ts';

const story = STORIES[0], setups = story.scenes.flatMap((s) => s.nodes.flatMap((n) => (n.effects ?? []).flatMap((e) => (e.k === 'battle' ? [e.setup] : []))));
for (const setup of setups) for (const [label, guns, crew, level] of [['no guns, base crew', 0, 1.4, 'easy'], ['no guns, base crew', 0, 1.4, 'normal'], ['4 swivels, more crew', 4, 1.9, 'normal']] as const) {
  let won = 0, rounds = 0; const N = 200, why: Record<string, number> = {};
  for (let seed = 1; seed <= N; seed++) {
    const st = newGame(story.hero, seed); openGame(st, story);
    st.officers.push({ id: 'zengjiugeng', post: 'navigator', loyalty: 65 });
    const s = st.fleet[0]; s.guns = guns; s.gun = guns ? 'swivel' : null; s.shot = 24; s.crew = Math.min(SHIP[s.def].maxCrew, Math.round(SHIP[s.def].minCrew * crew));
    let b: BattleState = openBattle(st, setup, '林海月'); b.sides[0].ai = level;
    for (let i = 0; b.phase !== 'over'; i++) {
      assert(i < 4000, 'endless');
      if (i === 25) b = JSON.parse(JSON.stringify(b)) as BattleState;
      if (b.phase === 'duel') { while (!b.duel!.result) playRound(b.duel!, duelCard(b, 0), duelCard(b, 1)); settleDuel(b); } else if (!aiStep(b)) answerDuel(b, false);
    }
    const r = closeBattle(st, b, setup); if (r.outcome === 'won') won++;
    rounds += b.round; why[b.result!.reason] = (why[b.result!.reason] ?? 0) + 1;
    assert(st.fleet.length >= 1 && st.fleet.every((x) => x.hull >= 1 && x.crew >= 1 && x.sick <= x.crew && x.crew <= SHIP[x.def].maxCrew), 'bad fleet after battle');
  }
  console.log(`${setup.name} | ${label}, played like ${level}: won ${((100 * won) / N).toFixed(0)}%, ${(rounds / N).toFixed(1)} rounds`, JSON.stringify(why));
}
{ // friends turn up only when they have cause to, fight on our side, and never end up in the fleet
  const setup: BattleSetup = { id: 'friends', name: '六条船', enemy: [{ ship: 'caravel', name: '甲' }, { ship: 'caravel', name: '乙' }, { ship: 'galleass', name: '丙' }].map((e) => ({ ...e, ship: SHIP[e.ship] ? e.ship : 'fuchuan' })), difficulty: 1.4, canFlee: false,
    allies: [{ ship: 'fuchuan', name: '友甲', gift: 'guns' }, { ship: 'fuchuan', name: '友乙', gift: 'boarding', if: [{ k: 'flag', id: 'friend' }] }, { ship: 'lancaran', name: '友丙', gift: 'sailing' }] };
  let alone = 0, helped = 0; const N = 60;
  for (let seed = 1; seed <= N; seed++) for (const help of [false, true]) {
    const st = newGame(story.hero, seed); openGame(st, story); if (help) st.flags.friend = 1; st.fleet[0].crew = Math.round(SHIP[st.fleet[0].def].minCrew * 1.8);
    const b = openBattle(st, help ? setup : { ...setup, allies: undefined }, '林海月'); assert.equal(b.ships.filter((s) => s.side === 0).length, help ? 4 : 1); b.sides[0].ai = 'normal';
    while (b.phase !== 'over') if (b.phase === 'duel') { while (!b.duel!.result) playRound(b.duel!, duelCard(b, 0), duelCard(b, 1)); settleDuel(b); } else if (!aiStep(b)) answerDuel(b, false);
    const r = closeBattle(st, b, setup); assert.equal(st.fleet.length, 1); if (r.outcome === 'won') { if (help) helped++; else alone++; }
  }
  const st = newGame(story.hero, 1); openGame(st, story); assert.equal(openBattle(st, setup, '林海月').ships.filter((s) => s.side === 0).length, 3, 'one friend had no cause to come');
  assert(helped > alone + N * 0.3, `${alone} ${helped}`); console.log(`friends in battle: won ${alone}/${N} alone, ${helped}/${N} with three friends`); }
