import type { Shape } from './pieces';

export const SIZE = 8;
export const EMPTY = -1;

/** Плоское поле SIZE×SIZE: в клетке индекс цвета или EMPTY. */
export type Board = readonly number[];

export const index = (row: number, col: number) => row * SIZE + col;

export function emptyBoard(): Board {
  return Array<number>(SIZE * SIZE).fill(EMPTY);
}

export function canPlace(board: Board, shape: Shape, row: number, col: number): boolean {
  for (const [r, c] of shape.cells) {
    const rr = row + r;
    const cc = col + c;
    if (rr < 0 || cc < 0 || rr >= SIZE || cc >= SIZE) return false;
    if (board[index(rr, cc)] !== EMPTY) return false;
  }
  return true;
}

export function stamp(board: Board, shape: Shape, row: number, col: number, color: number): Board {
  const next = [...board];
  for (const [r, c] of shape.cells) next[index(row + r, col + c)] = color;
  return next;
}

/** Индексы клеток во всех заполненных строках и столбцах. */
export function fullLines(board: Board): { cells: Set<number>; lines: number } {
  const cells = new Set<number>();
  let lines = 0;
  for (let r = 0; r < SIZE; r++) {
    let full = true;
    for (let c = 0; c < SIZE && full; c++) full = board[index(r, c)] !== EMPTY;
    if (full) {
      lines++;
      for (let c = 0; c < SIZE; c++) cells.add(index(r, c));
    }
  }
  for (let c = 0; c < SIZE; c++) {
    let full = true;
    for (let r = 0; r < SIZE && full; r++) full = board[index(r, c)] !== EMPTY;
    if (full) {
      lines++;
      for (let r = 0; r < SIZE; r++) cells.add(index(r, c));
    }
  }
  return { cells, lines };
}

export function clearCells(board: Board, cells: Set<number>): Board {
  return board.map((v, i) => (cells.has(i) ? EMPTY : v));
}

export function fitsAnywhere(board: Board, shape: Shape): boolean {
  for (let r = 0; r <= SIZE - shape.rows; r++) {
    for (let c = 0; c <= SIZE - shape.cols; c++) {
      if (canPlace(board, shape, r, c)) return true;
    }
  }
  return false;
}
