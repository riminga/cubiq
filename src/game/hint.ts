import { canPlace, clearCells, EMPTY, fitsAnywhere, fullLines, index, SIZE, stamp, type Board } from './board';
import { TRAY_SIZE, type GameState, type TrayPiece } from './game';
import type { Shape } from './pieces';

export interface Hint {
  slot: number;
  row: number;
  col: number;
}

function placements(board: Board, shape: Shape): { row: number; col: number }[] {
  const result: { row: number; col: number }[] = [];
  for (let row = 0; row <= SIZE - shape.rows; row++) {
    for (let col = 0; col <= SIZE - shape.cols; col++) {
      if (canPlace(board, shape, row, col)) result.push({ row, col });
    }
  }
  return result;
}

function place(board: Board, shape: Shape, row: number, col: number): { board: Board; lines: number } {
  const stamped = stamp(board, shape, row, col, 0);
  const { cells, lines } = fullLines(stamped);
  return { board: clearCells(stamped, cells), lines };
}

const isFilled = (board: Board, r: number, c: number) =>
  r < 0 || c < 0 || r >= SIZE || c >= SIZE || board[index(r, c)] !== EMPTY;

/** Насколько удобно поле для следующих фигур: штраф за «дыры», которые трудно заполнить. */
function boardPenalty(board: Board): number {
  let penalty = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[index(r, c)] !== EMPTY) continue;
      const walls =
        Number(isFilled(board, r - 1, c)) +
        Number(isFilled(board, r + 1, c)) +
        Number(isFilled(board, r, c - 1)) +
        Number(isFilled(board, r, c + 1));
      if (walls === 4) penalty += 6;
      else if (walls === 3) penalty += 2;
    }
  }
  return penalty;
}

/** Сколько сторон фигуры прилегает к стенкам или блокам — компактные ходы лучше. */
function contact(board: Board, shape: Shape, row: number, col: number): number {
  const own = new Set(shape.cells.map(([r, c]) => index(row + r, col + c)));
  let touching = 0;
  for (const [r, c] of shape.cells) {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const rr = row + r + dr;
      const cc = col + c + dc;
      const inside = rr >= 0 && cc >= 0 && rr < SIZE && cc < SIZE;
      if (!inside || (board[index(rr, cc)] !== EMPTY && !own.has(index(rr, cc)))) touching++;
    }
  }
  return touching;
}

/** Лучший ход «на глаз»: линии, компактность, без дыр и чтобы остальные фигуры ещё влезали. */
function heuristicHint(state: GameState): Hint | null {
  let best: Hint | null = null;
  let bestValue = -Infinity;
  state.tray.forEach((piece, slot) => {
    if (!piece) return;
    for (const { row, col } of placements(state.board, piece.shape)) {
      const after = place(state.board, piece.shape, row, col);
      const others = state.tray.filter((p, i): p is TrayPiece => p !== null && i !== slot);
      const stuck = others.filter((p) => !fitsAnywhere(after.board, p.shape)).length;
      const value =
        after.lines * 60 +
        (state.combo > 0 && after.lines > 0 ? 25 : 0) +
        contact(state.board, piece.shape, row, col) * 2 -
        boardPenalty(after.board) -
        stuck * 120;
      if (value > bestValue) {
        bestValue = value;
        best = { slot, row, col };
      }
    }
  });
  return best;
}

/** Головоломка: ищем ход, после которого поле ещё можно полностью очистить. */
function puzzleHint(state: GameState): Hint | null {
  const seen = new Set<string>();
  let budget = 20_000;

  const solve = (board: Board, tray: (TrayPiece | null)[], queue: TrayPiece[]): Hint | null | false => {
    if (budget-- <= 0) return false;
    const key = `${board.join(',')}|${tray.map((p) => p?.id ?? '-').join(',')}|${queue.length}`;
    if (seen.has(key)) return false;
    seen.add(key);
    // Сначала пробуем ходы, которые очищают линии: в головоломках решение обычно из них и состоит.
    // Ещё раньше — ход из решения, по которому построен уровень.
    const moves: { slot: number; row: number; col: number; after: ReturnType<typeof place>; rank: number }[] = [];
    for (let slot = 0; slot < tray.length; slot++) {
      const piece = tray[slot];
      if (!piece) continue;
      for (const { row, col } of placements(board, piece.shape)) {
        const after = place(board, piece.shape, row, col);
        const planned = piece.target?.row === row && piece.target?.col === col;
        moves.push({ slot, row, col, after, rank: planned ? 1000 - (piece.target?.step ?? 0) : after.lines });
      }
    }
    moves.sort((a, b) => b.rank - a.rank);
    for (const { slot, row, col, after } of moves) {
      const move = { slot, row, col };
      if (after.board.every((v) => v === EMPTY)) return move;
      let nextTray = tray.map((p, i) => (i === slot ? null : p));
      let nextQueue = queue;
      if (nextTray.every((p) => p === null)) {
        if (queue.length === 0) continue;
        nextTray = Array.from({ length: TRAY_SIZE }, (_, i) => queue[i] ?? null);
        nextQueue = queue.slice(TRAY_SIZE);
      }
      if (solve(after.board, nextTray, nextQueue)) return move;
    }
    return false;
  };

  return solve(state.board, state.tray, state.queue) || null;
}

export function findHint(state: GameState): Hint | null {
  if (state.over) return null;
  if (state.mode === 'puzzle') return puzzleHint(state) ?? heuristicHint(state);
  return heuristicHint(state);
}
