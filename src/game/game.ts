import {
  canPlace,
  clearCells,
  EMPTY,
  emptyBoard,
  fitsAnywhere,
  fullLines,
  index,
  stamp,
  type Board,
} from './board';
import { randomColor, randomShape, type Shape } from './pieces';
import { puzzleFor } from './puzzles';
import { hashString, mathRng, seededRng, type Rng } from './random';

export const TRAY_SIZE = 3;
/** Длительность партии «На время». */
export const TIMED_DURATION = 180_000;
/** Бесплатных подсказок за партию; дальше тратятся заработанные в заданиях. */
export const FREE_HINTS = 3;

export type GameMode = 'classic' | 'timed' | 'daily' | 'puzzle';

export interface TrayPiece {
  id: number;
  shape: Shape;
  color: number;
  /** Головоломка: позиция фигуры в решении уровня — для подсказки. */
  target?: { row: number; col: number; step: number };
}

export interface MoveResult {
  id: number;
  points: number;
  lines: number;
  combo: number;
  /** Клетки, очищенные этим ходом. */
  cleared: number[];
  /** Цвет каждой очищенной клетки (параллельно cleared) — для эффекта разлёта. */
  clearedColors: number[];
  /** Клетки, куда встала фигура (включая потом очищенные). */
  placed: number[];
}

export type EndReason = 'noMoves' | 'timeUp' | 'solved' | 'outOfPieces';

export interface GameState {
  mode: GameMode;
  board: Board;
  tray: (TrayPiece | null)[];
  score: number;
  best: number;
  /** Сколько ходов подряд очищали линии. */
  combo: number;
  over: boolean;
  endReason: EndReason | null;
  lastMove: MoveResult | null;
  /** Состояние генератора фигур; null — случайные фигуры (классика и «На время»). */
  rng: number | null;
  /** Головоломка: номер уровня и фигуры, которые ещё не пришли в лоток. */
  level: number;
  queue: TrayPiece[];
  /** «На время»: сколько осталось, мс. */
  timeLeft: number;
  hintsUsed: number;
  /** Итоги партии — для таблицы рекордов. */
  linesCleared: number;
  maxCombo: number;
  moves: number;
}

/** То, что сохраняем между запусками: партия без рекорда и эффектов последнего хода. */
export type SavedGame = Omit<GameState, 'best' | 'lastMove'>;

export function saveGame(state: GameState): SavedGame {
  const { best: _best, lastMove: _lastMove, ...saved } = state;
  return saved;
}

let nextId = 1;

/** Восстанавливает сохранённую партию; null — если данные повреждены. */
export function restoreGame(saved: Partial<SavedGame> | null | undefined, best: number): GameState | null {
  if (!saved || !Array.isArray(saved.board) || saved.board.length !== emptyBoard().length) return null;
  if (!Array.isArray(saved.tray) || saved.tray.length !== TRAY_SIZE) return null;
  for (const p of [...saved.tray, ...(saved.queue ?? [])]) {
    if (p && typeof p.id === 'number') nextId = Math.max(nextId, p.id + 1);
  }
  const score = saved.score ?? 0;
  // Сохранения из прошлых версий — это классика без новых полей.
  return {
    mode: 'classic',
    combo: 0,
    over: false,
    endReason: null,
    rng: null,
    level: 0,
    queue: [],
    timeLeft: 0,
    hintsUsed: 0,
    linesCleared: 0,
    maxCombo: 0,
    moves: 0,
    ...saved,
    board: saved.board,
    tray: saved.tray,
    score,
    best: Math.max(best, score),
    lastMove: null,
  };
}

function rngFor(state: Pick<GameState, 'rng'>): Rng {
  return state.rng === null ? mathRng : seededRng(state.rng);
}

function makeTray(board: Board, rng: Rng): TrayPiece[] {
  // Несколько попыток, чтобы хотя бы одна фигура влезала на поле.
  let tray: TrayPiece[] = [];
  for (let attempt = 0; attempt < 30; attempt++) {
    tray = Array.from({ length: TRAY_SIZE }, () => ({
      id: nextId++,
      shape: randomShape(rng.next),
      color: randomColor(rng.next),
    }));
    if (tray.some((p) => fitsAnywhere(board, p.shape))) break;
  }
  return tray;
}

function takeFromQueue(queue: TrayPiece[]): { tray: (TrayPiece | null)[]; queue: TrayPiece[] } {
  const batch = queue.slice(0, TRAY_SIZE);
  return {
    tray: Array.from({ length: TRAY_SIZE }, (_, i) => batch[i] ?? null),
    queue: queue.slice(TRAY_SIZE),
  };
}

function baseState(mode: GameMode, best: number): Omit<GameState, 'board' | 'tray'> {
  return {
    mode,
    score: 0,
    best,
    combo: 0,
    over: false,
    endReason: null,
    lastMove: null,
    rng: null,
    level: 0,
    queue: [],
    timeLeft: mode === 'timed' ? TIMED_DURATION : 0,
    hintsUsed: 0,
    linesCleared: 0,
    maxCombo: 0,
    moves: 0,
  };
}

export function newGame(best: number, mode: Exclude<GameMode, 'puzzle' | 'daily'> = 'classic'): GameState {
  const board = emptyBoard();
  return { ...baseState(mode, best), board, tray: makeTray(board, mathRng) };
}

/** Ежедневный вызов: у всех игроков в этот день одни и те же фигуры. */
export function newDailyGame(day: string, best: number): GameState {
  const board = emptyBoard();
  const rng = seededRng(hashString(`cubiq-daily-${day}`));
  const tray = makeTray(board, rng);
  return { ...baseState('daily', best), board, tray, rng: rng.state };
}

export function newPuzzleGame(level: number): GameState {
  const puzzle = puzzleFor(level);
  const pieces = puzzle.pieces.map((p) => ({ id: nextId++, shape: p.shape, color: p.color, target: p.target }));
  const { tray, queue } = takeFromQueue(pieces);
  return { ...baseState('puzzle', 0), board: puzzle.board, tray, queue, level };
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

  const stamped = stamp(state.board, piece.shape, row, col, piece.color);
  const { cells, lines } = fullLines(stamped);
  const board = clearCells(stamped, cells);
  const cleared = [...cells];
  const placed = piece.shape.cells.map(([r, c]) => index(row + r, col + c));

  const combo = lines > 0 ? state.combo + 1 : 0;
  const points = scoreMove(piece.shape.cells.length, lines, combo);
  const score = state.score + points;

  let tray = state.tray.map((p, i) => (i === slot ? null : p));
  let queue = state.queue;
  let rngState = state.rng;
  if (tray.every((p) => p === null)) {
    if (state.mode === 'puzzle') {
      ({ tray, queue } = takeFromQueue(queue));
    } else {
      const rng = rngFor(state);
      tray = makeTray(board, rng);
      if (rngState !== null) rngState = rng.state;
    }
  }

  let endReason: EndReason | null = null;
  if (state.mode === 'puzzle' && board.every((v) => v === EMPTY)) endReason = 'solved';
  else if (tray.every((p) => p === null)) endReason = 'outOfPieces';
  else if (!tray.some((p) => p !== null && fitsAnywhere(board, p.shape))) endReason = 'noMoves';

  return {
    ...state,
    board,
    tray,
    queue,
    rng: rngState,
    score,
    best: Math.max(state.best, score),
    combo,
    over: endReason !== null,
    endReason,
    linesCleared: state.linesCleared + lines,
    maxCombo: Math.max(state.maxCombo, combo),
    moves: state.moves + 1,
    lastMove: {
      id: nextId++,
      points,
      lines,
      combo,
      cleared,
      clearedColors: cleared.map((i) => stamped[i]),
      placed,
    },
  };
}

/** Отсчёт времени в режиме «На время». */
export function tick(state: GameState, ms: number): GameState {
  if (state.mode !== 'timed' || state.over) return state;
  const timeLeft = Math.max(0, state.timeLeft - ms);
  if (timeLeft > 0) return { ...state, timeLeft };
  return { ...state, timeLeft, over: true, endReason: 'timeUp', lastMove: null };
}
