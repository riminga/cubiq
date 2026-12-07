import { EMPTY, emptyBoard, fullLines, index, SIZE, type Board } from './board';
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
  /** Фигуры в порядке, в котором они приходят в лоток (по три). */
  pieces: PuzzlePiece[];
}

/** Сколько ходов нужно на уровне: от 2 на первых до 9 на последних. */
export function puzzleMoves(level: number): number {
  return Math.min(9, 2 + Math.floor((level - 1) / 4));
}

type Line = { kind: 'row' | 'col'; at: number };

const lineCells = ({ kind, at }: Line) =>
  Array.from({ length: SIZE }, (_, k) => (kind === 'row' ? index(at, k) : index(k, at)));

const pick = <T,>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng.next() * items.length)];

/**
 * Один шаг «назад» от состояния after: выбираем линии, которые этот ход очистил,
 * и фигуру, которая их дополнила. Возвращает состояние до хода или null.
 */
function stepBack(after: Board, rng: Rng, maxPieceCells: number): { before: Board; piece: PuzzlePiece } | null {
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
    if (rng.next() < 0.3) {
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

const cache = new Map<number, Puzzle>();

/**
 * Уровень строится с конца: от пустого поля откатываем ходы, каждый из которых очищал линии.
 * Так у любой головоломки гарантированно есть решение, а уровни одинаковы у всех игроков.
 */
export function puzzleFor(level: number): Puzzle {
  const cached = cache.get(level);
  if (cached) return cached;

  const moves = puzzleMoves(level);
  const maxPieceCells = level <= 4 ? 4 : level <= 12 ? 5 : 9;
  for (let variant = 0; ; variant++) {
    const rng = seededRng(level * 7919 + variant * 104729 + 17);
    let board = emptyBoard();
    const reversed: PuzzlePiece[] = [];
    for (let step = 0; step < moves; step++) {
      const back = stepBack(board, rng, maxPieceCells);
      if (!back) break;
      board = back.before;
      reversed.push(back.piece);
    }
    if (reversed.length !== moves) continue;
    const filled = board.filter((v) => v !== EMPTY).length;
    // Слишком пустое или переполненное поле — неинтересно.
    if (filled < 6 || filled > SIZE * SIZE - 14) continue;
    const puzzle = { level, board, pieces: reversed.reverse().map((p, step) => ({ ...p, target: { ...p.target, step } })) };
    cache.set(level, puzzle);
    return puzzle;
  }
}
