// Every door, townsperson and gangway of a walkable town can be reached on foot.
const R = new URL('../src/', import.meta.url).pathname;
const { TOWNS } = await import(R + 'town/maps.ts'), { buildGrid, findPath, free, doorOf, CELL } = await import(R + 'town/engine.ts'), { PORT } = await import(R + 'data/ports.ts');
for (const [id, m] of Object.entries(TOWNS) as [string, any][]) {
  const g = buildGrid(m), bad: string[] = [];
  if (!free(g, m.board[0], m.board[1] - 4)) bad.push('board spot blocked');
  const places = m.buildings.filter((b: any) => b.place !== 'house').map((b: any) => b.place);
  for (const f of PORT[id].facilities) if (!places.includes(f)) bad.push('no building for ' + f);
  for (const b of m.buildings) if (b.place !== 'house') { const d = doorOf(b); const p = findPath(g, [m.board[0], m.board[1] - 4], d); if (!p) bad.push('no way to ' + b.place); else if (Math.hypot(p.at(-1)[0] - d[0], p.at(-1)[1] - d[1]) > 6) bad.push(`door of ${b.place} is ${Math.hypot(p.at(-1)[0] - d[0], p.at(-1)[1] - d[1]).toFixed(0)} away`); }
  for (const f of m.folk) if (!findPath(g, [m.board[0], m.board[1] - 4], f.at)) bad.push('cannot reach ' + f.name);
  let rows = ''; for (let r = 0; r < g.rows; r += 2) { for (let c = 0; c < g.cols; c += 2) rows += g.solid[r * g.cols + c] ? '#' : '.'; rows += '\n'; }
  console.log(id, g.cols, g.rows, bad.length ? bad.join('; ') : 'ok'); if (process.argv[2]) console.log(rows); if (bad.length) process.exitCode = 1;
}
