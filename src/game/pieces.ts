export type Cell = readonly [row: number, col: number];

export interface Shape {
  cells: Cell[];
  rows: number;
  cols: number;
}

/** Цвета блоков. Индекс цвета хранится в клетках поля. */
export const PALETTE = [
  '#FF6B6B',
  '#FFB347',
  '#9BE15D',
  '#2EC4B6',
  '#4D96FF',
  '#9D4EDD',
  '#FF70A6',
] as const;

/** Базовые фигуры. Повороты генерируются автоматически. */
const BASE_PATTERNS: string[][] = [
  ['X'],
  ['XX'],
  ['XXX'],
  ['XXXX'],
  ['XXXXX'],
  ['XX', 'XX'],
  ['XXX', 'XXX'],
  ['XXX', 'XXX', 'XXX'],
  ['XX', 'X.'],
  ['XXX', 'X..'],
  ['XXX', '..X'],
  ['XXX', '.X.'],
  ['XX.', '.XX'],
  ['.XX', 'XX.'],
  ['XXX', 'X..', 'X..'],
];

function normalize(cells: Cell[]): Shape {
  const minR = Math.min(...cells.map(([r]) => r));
  const minC = Math.min(...cells.map(([, c]) => c));
  const shifted = cells
    .map(([r, c]) => [r - minR, c - minC] as const)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return {
    cells: shifted,
    rows: Math.max(...shifted.map(([r]) => r)) + 1,
    cols: Math.max(...shifted.map(([, c]) => c)) + 1,
  };
}

function parse(pattern: string[]): Shape {
  const cells: Cell[] = [];
  pattern.forEach((line, r) => {
    [...line].forEach((ch, c) => {
      if (ch === 'X') cells.push([r, c]);
    });
  });
  return normalize(cells);
}

function rotate(shape: Shape): Shape {
  return normalize(shape.cells.map(([r, c]) => [c, shape.rows - 1 - r] as const));
}

const keyOf = (shape: Shape) => shape.cells.map(([r, c]) => `${r}:${c}`).join('|');

function rotations(base: Shape): Shape[] {
  const result: Shape[] = [];
  const seen = new Set<string>();
  let current = base;
  for (let i = 0; i < 4; i++) {
    const key = keyOf(current);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(current);
    }
    current = rotate(current);
  }
  return result;
}

/** Для каждой базовой фигуры — список её уникальных поворотов. */
export const SHAPE_FAMILIES: Shape[][] = BASE_PATTERNS.map((p) => rotations(parse(p)));

export function randomShape(random: () => number = Math.random): Shape {
  const family = SHAPE_FAMILIES[Math.floor(random() * SHAPE_FAMILIES.length)];
  return family[Math.floor(random() * family.length)];
}

export function randomColor(random: () => number = Math.random): number {
  return Math.floor(random() * PALETTE.length);
}
