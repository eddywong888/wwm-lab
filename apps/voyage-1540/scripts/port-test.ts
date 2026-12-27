import assert from 'node:assert/strict';
import { PORT } from '../src/data/ports.ts';
import { SHIP } from '../src/data/ships.ts';
import { newGame } from '../src/sim/newGame.ts';
import { next } from '../src/sim/rng.ts';
import * as P from '../src/sim/port.ts';
import { pack, unpack } from '../src/sim/save.ts';
import { findRoute, followHour, gateOf } from '../src/sim/route.ts';
import { miles } from '../src/sim/sailing.ts';
import { buy, sell, goodsFor, loadOf } from '../src/sim/trade.ts';

{ const st = newGame('haiyue', 1);
  st.hour = 23; assert(P.isOpen(st, 'tavern') && P.isOpen(st, 'nightShop') && !P.isOpen(st, 'market'));
  st.hour = 25; assert(P.isOpen(st, 'tavern') && P.isOpen(st, 'nightShop'));
  st.hour = 27; assert(!P.isOpen(st, 'tavern') && !P.isOpen(st, 'nightShop')); }
{ const st = newGame('haiyue', 1); st.hour = 10; st.gold = 1e5; const s = st.fleet[0];
  const g0 = st.gold; assert(P.fitGuns(st, s, 'swivel', 4).ok); assert(P.fitGuns(st, s, 'swivel', 0).ok); assert(st.gold < g0, 'guns round trip made money');
  const g1 = st.gold; assert(P.buyShip(st, 'fuchuan', '海东青').ok); assert(P.sellShip(st, 2).ok); assert(st.gold < g1, 'ship round trip made money'); }

// A monkey presses every button at random. Rules must hold whatever it does.
let steps = 0, arrivals = 0; const refusals: Record<string, number> = {};
const [from, to] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 60)];
for (let seed = from; seed <= to; seed++) {
  let st = newGame('haiyue', seed); const r = { s: seed * 77 }; st.gold = 20000;
  const n = (k: number) => Math.floor(next(r) * k);
  for (let i = 0; i < 400; i++, steps++) {
    const s = st.fleet[n(st.fleet.length)];
    let res: { ok: boolean; why?: string } = { ok: true };
    if (st.at.kind === 'port') {
      const here = st.at.port, goods = goodsFor(st, here);
      switch (n(13)) {
        case 0: res = buy(st, s, goods[n(goods.length)].id, n(120) - 3); break;
        case 1: if (s.cargo.length) res = sell(st, s, s.cargo[n(s.cargo.length)].good, n(80)); break;
        case 2: res = P.supply(st, s, (['water', 'food', 'fresh'] as const)[n(3)], n(120) - 20); break;
        case 3: res = P.hireCrew(st, s, n(30)); break;
        case 4: { const l = P.shipsFor(st, here); if (l.length) res = P.buyShip(st, l[n(l.length)].id, '试船'); break; }
        case 5: res = P.sellShip(st, s.uid); break;
        case 6: res = P.repair(st, s); break;
        case 7: res = P.fitGuns(st, s, ['swivel', 'bowl', 'long', 'heavy'][n(4)], n(20)); break;
        case 8: res = P.bank(st, (['deposit', 'withdraw', 'borrow', 'repay'] as const)[n(4)], n(3000)); break;
        case 9: res = P.sleep(st, n(24)); break;
        case 10: st = unpack(pack(st)); break;
        default:
          for (const x of st.fleet) { x.crew = Math.max(x.crew, SHIP[x.def].minCrew); for (const k of ['water', 'food'] as const) P.supply(st, x, k, 40); }
          res = P.depart(st);
      }
    } else {
      const pos = st.at.pos, near = Object.values(PORT).sort((a, b) => miles(pos, a) - miles(pos, b)), goal = near[1 + n(5)];
      const left = findRoute(pos, gateOf(goal.id)) ?? [];
      for (let h = 0; h < 24 * 25 && st.at.kind === 'sea'; h++) { if (left.length) followHour(st, left); if (P.portNear(st)?.id === goal.id) { P.dock(st); arrivals++; } }
    }
    if (!res.ok) refusals[res.why!] = (refusals[res.why!] ?? 0) + 1;
    assert(st.gold >= 0 && Number.isFinite(st.gold) && st.bank >= 0 && st.debt >= 0, `money ${st.gold} ${st.bank} ${st.debt}`);
    assert(st.fleet.length >= 1 && st.fleet.length <= 10);
    for (const x of st.fleet) {
      assert(x.crew >= 0 && x.crew <= SHIP[x.def].maxCrew && x.sick >= 0 && x.sick <= x.crew, `crew ${x.crew}/${x.sick}`);
      assert(x.water >= 0 && x.food >= 0 && x.fresh >= 0 && x.hull >= 0 && x.hull <= x.maxHull);
      assert(loadOf(x) <= SHIP[x.def].hold + 1, `overloaded ${x.def} ${loadOf(x)}/${SHIP[x.def].hold}`);
    }
  }
}
console.log(`monkey: ${steps} actions, ${arrivals} arrivals, no rule broken`);
console.log(Object.entries(refusals).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(' | '));
