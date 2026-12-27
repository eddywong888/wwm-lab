import { GOOD, GOODS } from '../src/data/goods.ts';
import { ITEM, ITEMS, SHELVES } from '../src/data/items.ts';
import { OFFICER, OFFICERS } from '../src/data/officers.ts';
import { PORT, PORTS } from '../src/data/ports.ts';
import { SHIP, SHIPS } from '../src/data/ships.ts';
import { SITE, SITES } from '../src/data/sites.ts';
import type { PortDef } from '../src/data/types.ts';
import { WORLD_GOODS, WORLD_ITEMS, WORLD_OFFICERS, WORLD_PORTS, WORLD_SHELVES, WORLD_SHIPS, WORLD_SITES } from '../src/data/world/index.ts';

const add = <T extends { id: string }>(list: T[], byId: Record<string, T>, extra: T[]) => { for (const x of extra) { list.push(x); byId[x.id] = x; } };

/** Adds the switched-off world to the live lists, in this process only. Call it before any price or route is worked out. */
export function combineWorld() {
  const live = { ports: PORTS.length, goods: GOODS.length, sites: SITES.length, items: ITEMS.length, ships: SHIPS.length, officers: OFFICERS.length };
  add(PORTS, PORT, WORLD_PORTS as PortDef[]);
  add(GOODS, GOOD, WORLD_GOODS);
  add(SITES, SITE, WORLD_SITES);
  add(ITEMS, ITEM, WORLD_ITEMS);
  add(SHIPS, SHIP, WORLD_SHIPS);
  add(OFFICERS, OFFICER, WORLD_OFFICERS);
  Object.assign(SHELVES, WORLD_SHELVES);
  return live;
}
