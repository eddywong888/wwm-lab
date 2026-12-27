import { GOODS } from '../src/data/goods.ts';
import { ITEMS } from '../src/data/items.ts';
import { OFFICERS } from '../src/data/officers.ts';
import { PORTS } from '../src/data/ports.ts';
import { SHIPS } from '../src/data/ships.ts';
import { SITES } from '../src/data/sites.ts';
import { WORLD_GOODS, WORLD_ITEMS, WORLD_OFFICERS, WORLD_PORTS, WORLD_SHIPS, WORLD_SITES } from '../src/data/world/index.ts';

/** How many entries of each list came before the wider world was added; everything after that index is new. */
export const combineWorld = () => ({
  ports: PORTS.length - WORLD_PORTS.length, goods: GOODS.length - WORLD_GOODS.length, sites: SITES.length - WORLD_SITES.length,
  items: ITEMS.length - WORLD_ITEMS.length, ships: SHIPS.length - WORLD_SHIPS.length, officers: OFFICERS.length - WORLD_OFFICERS.length,
});
