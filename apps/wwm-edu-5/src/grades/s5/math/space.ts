import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fmt, mcqQ, numericQ, wrongNumbers } from './helpers';
import { joinedCuboids, polygonOnSquare, rectangleSquareRow, rectangleWithSquare, rectangleWithTriangle } from './diagrams';

export const meta: GeneratorMeta = { id: 'space', name: bi('Shapes and space', '图形与空间'), icon: 'shapes', term: 2 };

const POLYGONS = [
  { sides: 3, en: 'equilateral triangle', zh: '等边三角形' },
  { sides: 4, en: 'square', zh: '正方形' },
  { sides: 5, en: 'regular pentagon', zh: '正五边形' },
  { sides: 6, en: 'regular hexagon', zh: '正六边形' },
  { sides: 7, en: 'regular heptagon', zh: '正七边形' },
  { sides: 8, en: 'regular octagon', zh: '正八边形' },
];
const diagonals = (n: number) => n * (n - 3) / 2;
const interior = (n: number) => (n - 2) * 180 / n;

function polygon(rng: Rng, difficulty: Difficulty): Question {
  const kind = rng.pick(difficulty === 'standard' ? ['sides', 'symmetry', 'name', 'diagonals'] : ['diagonals', 'angle', 'angleSum', 'symmetry']);
  // A heptagon's interior angle is not a whole number, so angle questions leave it out.
  const shape = rng.pick(kind === 'angle' ? POLYGONS.filter((p) => p.sides !== 7) : kind === 'diagonals' ? POLYGONS.slice(1) : POLYGONS);
  const n = shape.sides;
  const base = { topic: meta.id };
  if (kind === 'name') {
    const label = (p: typeof shape) => `${p.en} / ${p.zh}`;
    return mcqQ({ ...base, id: `sp-name-${n}`,
      prompt: bi(`A polygon has ${n} equal sides and ${n} equal angles. What is it called?`, `一个多边形有 ${n} 条相等的边和 ${n} 个相等的角。它叫什么？`),
      explain: bi(`A regular polygon with ${n} sides is a ${shape.en}.`, `有 ${n} 条边的正多边形是${shape.zh}。`),
    }, rng, label(shape), rng.shuffle(POLYGONS.filter((p) => p !== shape)).map(label));
  }
  if (kind === 'sides') {
    return numericQ({ ...base, id: `sp-sides-${n}`,
      prompt: bi(`How many corners (vertices) does a ${shape.en} have?`, `${shape.zh}有多少个顶点（角）？`),
      explain: bi(`A ${shape.en} has ${n} sides, so it also has ${n} corners.`, `${shape.zh}有 ${n} 条边，所以也有 ${n} 个顶点。`),
    }, n);
  }
  if (kind === 'symmetry') {
    return numericQ({ ...base, id: `sp-symmetry-${n}`,
      prompt: bi(`How many axes of symmetry does a ${shape.en} have?`, `${shape.zh}有多少条对称轴？`),
      explain: bi(`A regular polygon has as many axes of symmetry as it has sides: ${n}.`, `正多边形的对称轴数目和边数相同：${n} 条。`),
    }, n);
  }
  if (kind === 'diagonals') {
    return numericQ({ ...base, id: `sp-diagonals-${n}`,
      prompt: bi(`How many diagonals does a ${shape.en} have?`, `${shape.zh}有多少条对角线？`),
      explain: bi(`From each corner you can draw ${n - 3} diagonal${n - 3 === 1 ? '' : 's'}. ${n} × ${n - 3} counts every diagonal twice, so ${n} × ${n - 3} ÷ 2 = ${diagonals(n)}.`, `每个顶点可以画 ${n - 3} 条对角线。${n} × ${n - 3} 把每条都数了两次，所以 ${n} × ${n - 3} ÷ 2 = ${diagonals(n)}。`),
    }, diagonals(n));
  }
  if (kind === 'angle') {
    return mcqQ({ ...base, id: `sp-angle-${n}`,
      prompt: bi(`Each interior angle of a ${shape.en} is the same size. What does each one measure?`, `${shape.zh}的每个内角一样大。每个内角是多少度？`),
      explain: bi(`The interior angles of a ${shape.en} add up to ${(n - 2) * 180}°. ${(n - 2) * 180}° ÷ ${n} = ${interior(n)}°.`, `${shape.zh}的内角和是 ${(n - 2) * 180}°。${(n - 2) * 180}° ÷ ${n} = ${interior(n)}°。`),
    }, rng, `${interior(n)}°`, [60, 90, 108, 120, 135, 144].filter((a) => a !== interior(n)).sort((a, b) => Math.abs(a - interior(n)) - Math.abs(b - interior(n))).map((a) => `${a}°`));
  }
  const angle = interior(shape.sides === 7 ? 8 : n);
  const count = shape.sides === 7 ? 8 : n;
  const used = POLYGONS.find((p) => p.sides === count)!;
  return numericQ({ ...base, id: `sp-anglesum-${count}`,
    prompt: bi(`Each interior angle of a ${used.en} measures ${angle}°. What is the sum of all its interior angles, in degrees?`, `${used.zh}的每个内角是 ${angle}°。它所有内角的和是多少度？`),
    explain: bi(`There are ${count} equal angles: ${count} × ${angle}° = ${count * angle}°.`, `共有 ${count} 个相等的内角：${count} × ${angle}° = ${count * angle}°。`),
  }, count * angle);
}

function compositePerimeter(rng: Rng, difficulty: Difficulty): Question {
  const side = rng.int(3, difficulty === 'standard' ? 12 : 40);
  if (rng.chance(0.5)) {
    const length = side + rng.int(2, difficulty === 'standard' ? 12 : 45);
    const answer = 2 * (length + side) + 4 * side - 2 * side;
    return numericQ({ id: `sp-perimeter-rs-${length}-${side}`, topic: meta.id, visual: rectangleSquareRow(length, side),
      prompt: bi(`A rectangle ${length} cm long and ${side} cm wide is joined to a square of side ${side} cm along a full ${side} cm side. What is the perimeter of the whole shape, in cm?`, `一个长 ${length} 厘米、宽 ${side} 厘米的长方形，和一个边长 ${side} 厘米的正方形沿着一条 ${side} 厘米的边完全拼在一起。整个图形的周长是多少厘米？`),
      explain: bi(`Together the shape is a rectangle ${length + side} cm by ${side} cm. Perimeter: 2 × (${length + side} + ${side}) = ${answer} cm. The joined side is inside, so it is not counted.`, `拼成后是一个长 ${length + side} 厘米、宽 ${side} 厘米的长方形。周长：2 × (${length + side} + ${side}) = ${answer} 厘米。拼接的那条边在里面，不算在周长内。`),
    }, answer);
  }
  const n = rng.pick([3, 5, 6, 8]);
  const shape = POLYGONS.find((p) => p.sides === n)!;
  const answer = (n + 4 - 2) * side;
  return numericQ({ id: `sp-perimeter-poly-${n}-${side}`, topic: meta.id, visual: polygonOnSquare(n, side),
    prompt: bi(`A ${shape.en} of side ${side} cm is joined to a square of side ${side} cm along one full side. What is the perimeter of the whole shape, in cm?`, `一个边长 ${side} 厘米的${shape.zh}，和一个边长 ${side} 厘米的正方形沿着一条边完全拼在一起。整个图形的周长是多少厘米？`),
    explain: bi(`The two shapes have ${n} + 4 = ${n + 4} sides, but the joined side of each is inside. ${n + 4} − 2 = ${n + 2} sides remain on the outside: ${n + 2} × ${side} = ${answer} cm.`, `两个图形共有 ${n} + 4 = ${n + 4} 条边，但拼接处各有一条边在里面。外围剩下 ${n + 4} − 2 = ${n + 2} 条边：${n + 2} × ${side} = ${answer} 厘米。`),
  }, answer);
}

function compositeArea(rng: Rng, difficulty: Difficulty): Question {
  const max = difficulty === 'standard' ? 12 : 40;
  const length = rng.int(5, max + 6);
  const width = rng.int(3, max);
  if (rng.chance(0.5)) {
    const side = rng.int(2, width);
    const answer = length * width + side * side;
    return mcqQ({ id: `sp-area-rs-${length}-${width}-${side}`, topic: meta.id, visual: rectangleWithSquare(length, width, side),
      prompt: bi(`A shape is made of a rectangle ${length} cm by ${width} cm and a square of side ${side} cm joined along an edge, without overlapping. What is the area of the shape?`, `一个图形由一个长 ${length} 厘米、宽 ${width} 厘米的长方形和一个边长 ${side} 厘米的正方形沿边拼成，没有重叠。这个图形的面积是多少？`),
      explain: bi(`Add the two areas: ${length} × ${width} = ${fmt(length * width)} and ${side} × ${side} = ${side * side}. Total: ${fmt(answer)} cm².`, `把两个面积相加：${length} × ${width} = ${fmt(length * width)}，${side} × ${side} = ${side * side}。合计：${fmt(answer)} 平方厘米。`),
    }, rng, `${fmt(answer)} cm²`, wrongNumbers(rng, answer, [length * width + 4 * side, 2 * (length + width) + 4 * side, length * width - side * side, length * width + 2 * side], (n) => `${fmt(n)} cm²`));
  }
  const height = rng.int(1, Math.floor(max / 2)) * 2;
  const triangle = width * height / 2;
  const answer = length * width + triangle;
  return mcqQ({ id: `sp-area-rt-${length}-${width}-${height}`, topic: meta.id, visual: rectangleWithTriangle(length, width, height),
    prompt: bi(`A right-angled triangle is joined to a rectangle ${length} cm by ${width} cm. The two sides that form the triangle's right angle are ${width} cm and ${height} cm, and the ${width} cm side lies along the rectangle's ${width} cm side. What is the area of the whole shape?`, `一个直角三角形和一个长 ${length} 厘米、宽 ${width} 厘米的长方形拼在一起。三角形的两条直角边是 ${width} 厘米和 ${height} 厘米，其中 ${width} 厘米的边贴着长方形 ${width} 厘米的边。整个图形的面积是多少？`),
    explain: bi(`Rectangle: ${length} × ${width} = ${fmt(length * width)}. Triangle: 1/2 × ${width} × ${height} = ${triangle}. Total: ${fmt(answer)} cm².`, `长方形：${length} × ${width} = ${fmt(length * width)}。三角形：1/2 × ${width} × ${height} = ${triangle}。合计：${fmt(answer)} 平方厘米。`),
  }, rng, `${fmt(answer)} cm²`, wrongNumbers(rng, answer, [length * width + width * height, length * width + width + height, length * width - triangle, (length + height) * width], (n) => `${fmt(n)} cm²`));
}

function compositeVolume(rng: Rng, difficulty: Difficulty): Question {
  const max = difficulty === 'standard' ? 8 : 20;
  const a = [rng.int(3, max + 4), rng.int(2, max), rng.int(2, max)];
  const cube = difficulty === 'standard' || rng.chance(0.4);
  const side = rng.int(2, max);
  const b = cube ? [side, side, side] : [rng.int(2, max), rng.int(2, max), rng.int(2, max)];
  const va = a[0] * a[1] * a[2];
  const vb = b[0] * b[1] * b[2];
  return numericQ({ id: `sp-volume-${a.join('x')}-${b.join('x')}`, topic: meta.id, visual: joinedCuboids(a, b, cube),
    prompt: bi(`A solid is made by joining a cuboid ${a[0]} cm × ${a[1]} cm × ${a[2]} cm to ${cube ? `a cube of side ${side} cm` : `another cuboid ${b[0]} cm × ${b[1]} cm × ${b[2]} cm`}. What is the volume of the solid, in cm³?`, `一个立体由一个 ${a[0]} 厘米 × ${a[1]} 厘米 × ${a[2]} 厘米的长方体和${cube ? `一个边长 ${side} 厘米的正方体` : `另一个 ${b[0]} 厘米 × ${b[1]} 厘米 × ${b[2]} 厘米的长方体`}拼成。这个立体的体积是多少立方厘米？`),
    explain: bi(`Volume = length × width × height. First solid: ${fmt(va)} cm³. Second solid: ${fmt(vb)} cm³. Together: ${fmt(va + vb)} cm³.`, `体积 = 长 × 宽 × 高。第一个：${fmt(va)} 立方厘米。第二个：${fmt(vb)} 立方厘米。合计：${fmt(va + vb)} 立方厘米。`),
  }, va + vb);
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  return rng.pick([polygon, compositePerimeter, compositeArea, compositeVolume])(rng, difficulty);
}
