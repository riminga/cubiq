import {
  canPlace,
  clearCells,
  emptyBoard,
  fitsAnywhere,
  fullLines,
  stamp,
  type Board,
} from './board';
import { randomColor, randomShape, type Shape } from './pieces';

export const TRAY_SIZE = 3;

export interface TrayPiece {
  id: number;
  shape: Shape;
  color: number;
}

export interface MoveResult {
  id: number;
  points: number;
  lines: number;
  combo: number;
  /** Клетки, очищенные этим ходом. */
  cleared: number[];
}

export interface GameState {
  board: Board;
  tray: (TrayPiece | null)[];
  score: number;
  best: number;
  /** Сколько ходов подряд очищали линии. */
  combo: number;
  over: boolean;
  lastMove: MoveResult | null;
}

let nextId = 1;

function makeTray(board: Board): TrayPiece[] {
  // Несколько попыток, чтобы хотя бы одна фигура влезала на поле.
  let tray: TrayPiece[] = [];
  for (let attempt = 0; attempt < 30; attempt++) {
    tray = Array.from({ length: TRAY_SIZE }, () => ({
      id: nextId++,
      shape: randomShape(),
      color: randomColor(),
    }));
    if (tray.some((p) => fitsAnywhere(board, p.shape))) break;
  }
  return tray;
}

export function newGame(best: number): GameState {
  const board = emptyBoard();
  return { board, tray: makeTray(board), score: 0, best, combo: 0, over: false, lastMove: null };
}

/** Очки за ход: клетки фигуры + бонус за линии, умноженный на серию. */
export function scoreMove(cellsPlaced: number, lines: number, combo: number): number {
  if (lines === 0) return cellsPlaced;
  return cellsPlaced + 10 * lines * lines * Math.max(1, combo);
}

/** Ставит фигуру из слота. Возвращает null, если ход невозможен. */
export function applyMove(state: GameState, slot: number, row: number, col: number): GameState | null {
  const piece = state.tray[slot];
  if (!piece || state.over || !canPlace(state.board, piece.shape, row, col)) return null;

  const placed = stamp(state.board, piece.shape, row, col, piece.color);
  const { cells, lines } = fullLines(placed);
  const board = clearCells(placed, cells);

  const combo = lines > 0 ? state.combo + 1 : 0;
  const points = scoreMove(piece.shape.cells.length, lines, combo);
  const score = state.score + points;

  let tray = state.tray.map((p, i) => (i === slot ? null : p));
  if (tray.every((p) => p === null)) tray = makeTray(board);

  const over = !tray.some((p) => p !== null && fitsAnywhere(board, p.shape));

  return {
    board,
    tray,
    score,
    best: Math.max(state.best, score),
    combo,
    over,
    lastMove: { id: nextId++, points, lines, combo, cleared: [...cells] },
  };
}
