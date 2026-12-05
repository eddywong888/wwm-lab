// Deterministic benchmark scenarios. Each one builds a custom MissionDef (48x48, rock border)
// and an `orders` list: [{ unitIdx: [...], dest: {x, y} }], where unitIdx indexes into
// mission.player.units (spawn order). Mining scenarios set worker states directly instead.
//
// Every mission uses a `survive` objective that can't complete during a run, and the player
// always has living units, so checkObjectives() never ends the game early. The enemy has no
// units, no buildings and an empty AI profile, so nothing can interfere.

const W = 48;
const H = 48;
const NEVER = { t: 'survive', ticks: 1e9 };

/** ASCII map from a painter (x, y) -> char; the outer ring is always rock. */
function makeMap(paint = () => '.') {
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      row += x === 0 || y === 0 || x === W - 1 || y === H - 1 ? '#' : paint(x, y);
    }
    rows.push(row);
  }
  return rows;
}

/** cols x rows block of units with its top-left at (x0, y0); kinds alternate spearman/archer. */
function block(x0, y0, cols, rows, kinds = ['spearman', 'archer']) {
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) out.push({ kind: kinds[out.length % kinds.length], x: x0 + c, y: y0 + r });
  }
  return out;
}

const range = (from, n) => Array.from({ length: n }, (_, i) => from + i);

function mission(id, mapRows, playerUnits, playerBuildings = []) {
  return {
    id: `bench-${id}`,
    title: id,
    briefing: [],
    mapRows,
    playerStart: { x: 5, y: 23 },
    enemyStart: { x: 42, y: 23 },
    player: { gold: 0, lumber: 0, units: playerUnits, buildings: playerBuildings },
    enemy: {
      gold: 0,
      lumber: 0,
      units: [],
      buildings: [],
      ai: { goldWorkers: 0, lumberWorkers: 0, buildOrder: [], waves: [] },
    },
    objectives: [NEVER],
  };
}

// The 30-unit block used by open/choke scenarios: 6x5 at x 6..11, y 21..25 (centre ~8.5, 23).
const BLOCK30 = () => block(6, 21, 6, 5);
const FAR_EAST = { x: 37, y: 23 }; // ~28.5 tiles from the block centre

/** Left room x1..9, right room x38..46 (both y16..31), joined by a 2-wide corridor on rows 23-24. */
const corridorMap = () =>
  makeMap((x, y) => {
    const inRoom = (x <= 9 || x >= 38) && y >= 16 && y <= 31;
    const inCorridor = y === 23 || y === 24;
    return inRoom || inCorridor ? '.' : '#';
  });

/** A rock wall down column 24 with an open gap on rows [gapFrom, gapTo]. */
const wallMap = (gapFrom, gapTo) => makeMap((x, y) => (x === 24 && (y < gapFrom || y > gapTo) ? '#' : '.'));

function scatterRing(n, cx, cy) {
  const out = [];
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = i % 2 === 0 ? 12 : 17;
    const x = Math.round(cx + Math.cos(a) * r);
    const y = Math.round(cy + Math.sin(a) * r);
    const key = `${x},${y}`;
    if (seen.has(key)) throw new Error(`scatterRing: duplicate tile ${key}`);
    seen.add(key);
    out.push({ kind: i % 2 === 0 ? 'spearman' : 'archer', x, y });
  }
  return out;
}

export const SCENARIOS = [
  {
    name: 'open-30',
    desc: '30 spearmen+archers in a 6x5 block, ordered ~28 tiles east across open grass',
    mission: mission('open-30', makeMap(), BLOCK30()),
    orders: [{ unitIdx: range(0, 30), dest: FAR_EAST }],
  },
  {
    name: 'choke-30',
    desc: 'same block; rock wall at x=24 with a single 1-tile gap',
    mission: mission('choke-30', wallMap(23, 23), BLOCK30()),
    orders: [{ unitIdx: range(0, 30), dest: FAR_EAST }],
  },
  {
    name: 'choke-wide-30',
    desc: 'same block; rock wall at x=24 with a 3-tile gap',
    mission: mission('choke-wide-30', wallMap(22, 24), BLOCK30()),
    orders: [{ unitIdx: range(0, 30), dest: FAR_EAST }],
  },
  {
    name: 'headon-2x15',
    desc: 'two 5x3 groups in rooms joined by a 28-long, 2-wide corridor, swapping places on the same tick',
    mission: mission('headon-2x15', corridorMap(), [...block(3, 22, 5, 3), ...block(40, 22, 5, 3)]),
    orders: [
      { unitIdx: range(0, 15), dest: { x: 42, y: 23 } },
      { unitIdx: range(15, 15), dest: { x: 5, y: 23 } },
    ],
  },
  {
    name: 'scatter-40',
    desc: '40 units on two rings (r=12/17) around the map centre, all ordered to the centre',
    mission: mission('scatter-40', makeMap(), scatterRing(40, 24, 24)),
    orders: [{ unitIdx: range(0, 40), dest: { x: 24, y: 24 } }],
  },
  {
    name: 'idle-block',
    desc: '12 units ordered through the 2-wide corridor; 4 idle friendlies stand in it as two full-width pairs (x=20 and x=28)',
    mission: mission('idle-block', corridorMap(), [
      ...block(3, 22, 4, 3),
      ...[20, 28].flatMap((x) => [
        { kind: 'spearman', x, y: 23 },
        { kind: 'spearman', x, y: 24 },
      ]),
    ]),
    orders: [{ unitIdx: range(0, 12), dest: { x: 42, y: 23 } }],
  },
  {
    name: 'mining-10',
    desc: 'town hall at (8,22), gold mine at (20,22) (10 free tiles between footprints), 10 laborers on gold for 3000 ticks',
    mission: mission(
      'mining-10',
      makeMap(),
      block(10, 19, 5, 2, ['laborer']).concat(block(10, 25, 5, 2, ['laborer'])),
      [
        { kind: 'townhall', tx: 8, ty: 22 },
        // Campaign missions list gold mines under player.buildings too; the owner is ignored.
        { kind: 'goldmine', tx: 20, ty: 22 },
      ],
    ),
    mining: { unitIdx: range(0, 10), ticks: 3000 },
  },
];
