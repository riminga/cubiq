import { canPlace, clearCells, EMPTY, emptyBoard, fullLines, index, SIZE, stamp, type Board } from './board';
import { PALETTE, SHAPE_FAMILIES, type Shape } from './pieces';
import { seededRng, type Rng } from './random';

export const PUZZLE_COUNT = 30;

export interface PuzzlePiece {
  shape: Shape;
  color: number;
  /** Куда эта фигура встаёт в решении, по которому уровень построен. */
  target: { row: number; col: number; step: number };
}

export interface Puzzle {
  level: number;
  board: Board;
  /** Ровно три фигуры — все сразу в лотке, в перемешанном порядке. */
  pieces: PuzzlePiece[];
}

/** На каждом уровне ровно три фигуры, и все видны сразу. */
export const PUZZLE_PIECES = 3;

type Line = { kind: 'row' | 'col'; at: number };

const lineCells = ({ kind, at }: Line) =>
  Array.from({ length: SIZE }, (_, k) => (kind === 'row' ? index(at, k) : index(k, at)));

const pick = <T,>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng.next() * items.length)];

/**
 * Один шаг «назад» от состояния after: выбираем линии, которые этот ход очистил,
 * и фигуру, которая их дополнила. Возвращает состояние до хода или null.
 */
function stepBack(after: Board, rng: Rng, maxPieceCells: number, doubleChance: number): { before: Board; piece: PuzzlePiece } | null {
  const candidates: Line[] = [];
  for (let at = 0; at < SIZE; at++) {
    for (const kind of ['row', 'col'] as const) {
      const line = { kind, at };
      if (lineCells(line).every((i) => after[i] === EMPTY)) candidates.push(line);
    }
  }
  if (candidates.length === 0) return null;

  for (let attempt = 0; attempt < 40; attempt++) {
    const lines: Line[] = [pick(rng, candidates)];
    if (rng.next() < doubleChance) {
      const second = pick(rng, candidates);
      if (second.kind !== lines[0].kind || second.at !== lines[0].at) lines.push(second);
    }

    // Состояние сразу после того, как фигура встала, но до очистки линий.
    const full = [...after];
    const lineSet = new Set<number>();
    for (const line of lines) {
      for (const i of lineCells(line)) {
        lineSet.add(i);
        full[i] = Math.floor(rng.next() * PALETTE.length);
      }
    }
    // Должны заполниться ровно выбранные линии, а не ещё какие-то пересекающиеся.
    if (fullLines(full).lines !== lines.length) continue;

    const family = pick(rng, SHAPE_FAMILIES);
    const shape = pick(rng, family);
    if (shape.cells.length > maxPieceCells) continue;

    const spots: { row: number; col: number }[] = [];
    for (let row = 0; row <= SIZE - shape.rows; row++) {
      for (let col = 0; col <= SIZE - shape.cols; col++) {
        const cells = shape.cells.map(([r, c]) => index(row + r, col + c));
        if (!cells.every((i) => full[i] !== EMPTY)) continue;
        // Фигура должна задеть каждую очищаемую линию, иначе та была бы полной и до хода.
        if (!lines.every((line) => lineCells(line).some((i) => cells.includes(i)))) continue;
        // Хотя бы одна клетка — в очищаемой линии, чтобы ход был осмысленным.
        if (!cells.some((i) => lineSet.has(i))) continue;
        spots.push({ row, col });
      }
    }
    if (spots.length === 0) continue;

    const { row, col } = pick(rng, spots);
    const color = Math.floor(rng.next() * PALETTE.length);
    const before = [...full];
    for (const [r, c] of shape.cells) before[index(row + r, col + c)] = EMPTY;
    return { before, piece: { shape, color, target: { row, col, step: 0 } } };
  }
  return null;
}

/** Чем дальше уровень, тем крупнее фигуры и чаще ход очищает сразу две линии. */
function tier(level: number) {
  const t = (level - 1) / (PUZZLE_COUNT - 1);
  return { maxPieceCells: level <= 5 ? 4 : level <= 12 ? 5 : 9, doubleChance: 0.15 + 0.4 * t };
}

/**
 * Уровень строится с конца: от пустого поля откатываем ходы, каждый из которых очищал линии.
 * Так у любой головоломки гарантированно есть решение, а уровни одинаковы у всех игроков.
 */
export function generatePuzzle(level: number, variant: number): Puzzle | null {
  const { maxPieceCells, doubleChance } = tier(level);
  const rng = seededRng(level * 7919 + variant * 104729 + 17);
  let board = emptyBoard();
  const reversed: PuzzlePiece[] = [];
  for (let step = 0; step < PUZZLE_PIECES; step++) {
    const back = stepBack(board, rng, maxPieceCells, doubleChance);
    if (!back) return null;
    board = back.before;
    reversed.push(back.piece);
  }
  const filled = board.filter((v) => v !== EMPTY).length;
  // Слишком пустое или переполненное поле — неинтересно.
  if (filled < 8 || filled > SIZE * SIZE - 14) return null;
  const pieces = reversed.reverse().map((p, step) => ({ ...p, target: { ...p.target, step } }));
  // Порядок в лотке не должен подсказывать порядок ходов.
  for (let i = pieces.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
  }
  return { level, board, pieces };
}

/**
 * Вероятность решить уровень, играя «разумно наугад»: на каждом шаге равновероятно выбирается
 * любой ход, очищающий линию (а если таких нет — любой ход вообще). В решении каждый ход очищает
 * линии, поэтому сложность уровня — это ходы-ловушки: они тоже очищают линию, но ведут в тупик.
 */
export function solveChance(puzzle: Puzzle): number {
  const memo = new Map<string, number>();
  const walk = (board: Board, left: number): number => {
    if (left === 0) return board.every((v) => v === EMPTY) ? 1 : 0;
    const key = `${left}|${board.join(',')}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const clearing: number[] = [];
    const other: number[] = [];
    puzzle.pieces.forEach((piece, i) => {
      if (!(left & (1 << i))) return;
      for (let row = 0; row <= SIZE - piece.shape.rows; row++) {
        for (let col = 0; col <= SIZE - piece.shape.cols; col++) {
          if (!canPlace(board, piece.shape, row, col)) continue;
          const stamped = stamp(board, piece.shape, row, col, 0);
          const { cells, lines } = fullLines(stamped);
          const chance = walk(clearCells(stamped, cells), left & ~(1 << i));
          (lines > 0 ? clearing : other).push(chance);
        }
      }
    });
    const moves = clearing.length > 0 ? clearing : other;
    const chance = moves.length === 0 ? 0 : moves.reduce((a, b) => a + b, 0) / moves.length;
    memo.set(key, chance);
    return chance;
  };
  return walk(puzzle.board, (1 << puzzle.pieces.length) - 1);
}

/**
 * Номер варианта генератора для каждого уровня. Подобран скриптом
 * `scripts/pick-puzzles.ts` так, чтобы solveChance падала от уровня к уровню.
 */
const VARIANTS: readonly number[] = [
  2, 19, 4, 2, 137, 2, 23, 10, 59, 10, 29, 204, 236, 4, 197, 170, 51, 44, 112, 221, 253, 68, 109, 168, 261, 64, 17, 155, 57,
  43,
];

const cache = new Map<number, Puzzle>();

export function puzzleFor(level: number): Puzzle {
  const cached = cache.get(level);
  if (cached) return cached;
  let puzzle: Puzzle | null = null;
  for (let variant = VARIANTS[level - 1] ?? 0; !puzzle; variant++) puzzle = generatePuzzle(level, variant);
  cache.set(level, puzzle);
  return puzzle;
}
