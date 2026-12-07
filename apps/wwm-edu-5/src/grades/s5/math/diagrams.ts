import type { Bilingual, QuestionVisual } from '../../../engine/types';
import { bi } from './helpers';

/**
 * Diagrams for composite shapes. Each builder lays the shape out in its own
 * units, then `fit` scales it into a fixed frame, so every diagram is the same
 * width on the page and its labels are the same size.
 *
 * Lengths are drawn in proportion, except that a very short side is drawn a
 * little longer so its label still fits. The diagram says "not drawn to scale".
 */
type P = [number, number];
type Anchor = 'start' | 'middle' | 'end';
interface Note { at: P; dx: number; dy: number; text: string; anchor: Anchor }
interface Draft { faces: P[][]; joins: P[][]; corners: { at: P; a: P; b: P }[]; notes: Note[] }

const WIDTH = 420;
const BOX_W = 250;
const BOX_H = 165;
const TOP = 26;
const BOTTOM = 52;
const CORNER = 10;

const cm = (n: number) => `${n} cm`;
const below = (at: P, text: string): Note => ({ at, dx: 0, dy: 21, text, anchor: 'middle' });
const leftOf = (at: P, text: string): Note => ({ at, dx: -10, dy: 6, text, anchor: 'end' });
const rightOf = (at: P, text: string): Note => ({ at, dx: 10, dy: 6, text, anchor: 'start' });

/** Lengths to draw: true to scale, but never shorter than `floor` of the longest one. */
function drawn(values: readonly number[], floor = 0.24): (v: number) => number {
  const longest = Math.max(...values);
  return (v) => Math.max(v, longest * floor);
}

function fit(label: Bilingual, draft: Draft): QuestionVisual {
  const all = draft.faces.flat();
  const minX = Math.min(...all.map((p) => p[0]));
  const maxX = Math.max(...all.map((p) => p[0]));
  const minY = Math.min(...all.map((p) => p[1]));
  const maxY = Math.max(...all.map((p) => p[1]));
  const k = Math.min(BOX_W / (maxX - minX), BOX_H / (maxY - minY));
  const left = (WIDTH - (maxX - minX) * k) / 2;
  const round = (n: number) => Math.round(n * 10) / 10;
  const place = ([x, y]: P): P => [round(left + (x - minX) * k), round(TOP + (y - minY) * k)];
  const corners = draft.corners.map(({ at, a, b }) => {
    const [x, y] = place(at);
    return [[x + a[0] * CORNER, y + a[1] * CORNER], [x + (a[0] + b[0]) * CORNER, y + (a[1] + b[1]) * CORNER], [x + b[0] * CORNER, y + b[1] * CORNER]] as P[];
  });
  return {
    type: 'diagram',
    label,
    width: WIDTH,
    height: Math.round((maxY - minY) * k + TOP + BOTTOM),
    faces: draft.faces.map((face) => face.map(place)),
    joins: draft.joins.map((join) => join.map(place)),
    marks: corners,
    texts: draft.notes.map((note) => {
      const [x, y] = place(note.at);
      return { x: round(x + note.dx), y: round(y + note.dy), text: note.text, anchor: note.anchor };
    }),
  };
}

const FLAT_LABEL = bi('Diagram of the joined shape, with its sides labelled', '拼成的图形，标有各边的长度');
const SOLID_LABEL = bi('Diagram of the two joined solids, with their edges labelled', '拼在一起的两个立体，标有各棱的长度');

/** A rectangle `length` by `side` with a square of side `side` joined at its right end. */
export function rectangleSquareRow(length: number, side: number): QuestionVisual {
  const d = drawn([length, side]);
  const [L, S] = [d(length), d(side)];
  return fit(FLAT_LABEL, {
    faces: [[[0, 0], [L + S, 0], [L + S, S], [0, S]]],
    joins: [[[L, 0], [L, S]]],
    corners: [],
    notes: [below([L / 2, S], cm(length)), below([L + S / 2, S], cm(side)), leftOf([0, S / 2], cm(side))],
  });
}

/** A square with a regular polygon of the same side joined to its right side. */
export function polygonOnSquare(sides: number, side: number): QuestionVisual {
  const polygon: P[] = [[1, 0], [1, 1]];
  for (let i = 1; i < sides - 1; i++) {
    const angle = (90 - i * 360 / sides) * Math.PI / 180;
    const [x, y] = polygon[polygon.length - 1];
    polygon.push([x + Math.cos(angle), y + Math.sin(angle)]);
  }
  return fit(FLAT_LABEL, {
    faces: [[[1, 0], [0, 0], [0, 1], ...polygon.slice(1)]],
    joins: [[[1, 0], [1, 1]]],
    corners: [],
    notes: [leftOf([0, 0.5], cm(side))],
  });
}

/** A rectangle with a smaller square standing against its right side, bases level. */
export function rectangleWithSquare(length: number, width: number, side: number): QuestionVisual {
  const d = drawn([length, width, side]);
  const [L, W, S] = [d(length), d(width), d(side)];
  return fit(FLAT_LABEL, {
    faces: [[[0, 0], [L, 0], [L, W - S], [L + S, W - S], [L + S, W], [0, W]]],
    joins: [[[L, W - S], [L, W]]],
    corners: [],
    notes: [below([L / 2, W], cm(length)), leftOf([0, W / 2], cm(width)), below([L + S / 2, W], cm(side)), rightOf([L + S, W - S / 2], cm(side))],
  });
}

/** A rectangle with a right-angled triangle on its right side; the right angle is at the bottom. */
export function rectangleWithTriangle(length: number, width: number, height: number): QuestionVisual {
  const d = drawn([length, width, height]);
  const [L, W, H] = [d(length), d(width), d(height)];
  return fit(FLAT_LABEL, {
    faces: [[[0, 0], [L, 0], [L + H, W], [0, W]]],
    joins: [[[L, 0], [L, W]]],
    corners: [{ at: [L, W], a: [1, 0], b: [0, -1] }],
    notes: [below([L / 2, W], cm(length)), leftOf([0, W / 2], cm(width)), below([L + H / 2, W], cm(height))],
  });
}

/** Two cuboids standing side by side, drawn at a slant so three faces of each show. */
export function joinedCuboids(a: readonly number[], b: readonly number[], secondIsCube: boolean): QuestionVisual {
  const d = drawn([...a, ...b], 0.3);
  const back = (depth: number): P => [d(depth) * 0.36, -d(depth) * 0.3];
  const box = (x: number, [w, depth, h]: number[]) => {
    const [W, H] = [d(w), d(h)];
    const [bx, by] = back(depth);
    return {
      front: [[x, 0], [x + W, 0], [x + W, -H], [x, -H]] as P[],
      top: [[x, -H], [x + W, -H], [x + W + bx, -H + by], [x + bx, -H + by]] as P[],
      side: [[x + W, 0], [x + W + bx, by], [x + W + bx, -H + by], [x + W, -H]] as P[],
      W, H, bx, by,
    };
  };
  const first = box(0, [...a]);
  const second = box(first.W, [...b]);
  const notes: Note[] = [
    below([first.W / 2, 0], cm(a[0])),
    leftOf([0, -first.H / 2], cm(a[2])),
    { at: [first.bx / 2, -first.H + first.by / 2], dx: -10, dy: 2, text: cm(a[1]), anchor: 'end' },
    below([first.W + second.W / 2, 0], cm(b[0])),
  ];
  if (!secondIsCube) {
    notes.push(
      rightOf([first.W + second.W + second.bx, second.by - second.H / 2], cm(b[2])),
      { at: [first.W + second.W + second.bx / 2, second.by / 2], dx: 10, dy: 18, text: cm(b[1]), anchor: 'start' },
    );
  }
  // The second solid is drawn last: it stands in front of the first one's right face.
  return fit(SOLID_LABEL, {
    faces: [first.side, first.top, first.front, second.side, second.top, second.front],
    joins: [],
    corners: [],
    notes,
  });
}
