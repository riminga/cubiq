import { EMPTY } from './board';
import type { GameState } from './game';

export interface Stats {
  gamesPlayed: number;
  bestScore: number;
  totalScore: number;
  linesCleared: number;
  piecesPlaced: number;
  bestCombo: number;
  bestLinesAtOnce: number;
}

export const EMPTY_STATS: Stats = {
  gamesPlayed: 0,
  bestScore: 0,
  totalScore: 0,
  linesCleared: 0,
  piecesPlaced: 0,
  bestCombo: 0,
  bestLinesAtOnce: 0,
};

interface Context {
  stats: Stats;
  game: GameState;
}

interface Achievement {
  id: AchievementId;
  icon: string;
  /** Прогресс 0..1 — для полоски в списке. */
  progress: (ctx: { stats: Stats }) => number;
  /** Выполнено ли прямо сейчас (с учётом текущей партии). */
  done: (ctx: Context) => boolean;
}

export type AchievementId =
  | 'first_game'
  | 'score_500'
  | 'score_1000'
  | 'score_2500'
  | 'score_5000'
  | 'score_10000'
  | 'lines_2'
  | 'lines_3'
  | 'lines_4'
  | 'combo_3'
  | 'combo_5'
  | 'combo_10'
  | 'clear_board'
  | 'games_10'
  | 'games_50'
  | 'total_lines_100'
  | 'total_lines_1000';

const ratio = (value: number, goal: number) => Math.min(1, value / goal);

const score = (id: AchievementId, goal: number, icon: string): Achievement => ({
  id,
  icon,
  progress: ({ stats }) => ratio(stats.bestScore, goal),
  done: ({ stats, game }) => Math.max(stats.bestScore, game.mode === 'puzzle' ? 0 : game.score) >= goal,
});

const linesAtOnce = (id: AchievementId, goal: number, icon: string): Achievement => ({
  id,
  icon,
  progress: ({ stats }) => ratio(stats.bestLinesAtOnce, goal),
  done: ({ stats }) => stats.bestLinesAtOnce >= goal,
});

const combo = (id: AchievementId, goal: number, icon: string): Achievement => ({
  id,
  icon,
  progress: ({ stats }) => ratio(stats.bestCombo, goal),
  done: ({ stats }) => stats.bestCombo >= goal,
});

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first_game',
    icon: '🎮',
    progress: ({ stats }) => ratio(stats.gamesPlayed, 1),
    done: ({ stats }) => stats.gamesPlayed >= 1,
  },
  score('score_500', 500, '⭐'),
  score('score_1000', 1000, '🌟'),
  score('score_2500', 2500, '🔥'),
  score('score_5000', 5000, '🏅'),
  score('score_10000', 10000, '👑'),
  linesAtOnce('lines_2', 2, '✌️'),
  linesAtOnce('lines_3', 3, '💥'),
  linesAtOnce('lines_4', 4, '🧹'),
  combo('combo_3', 3, '⚡'),
  combo('combo_5', 5, '🚀'),
  combo('combo_10', 10, '🌈'),
  {
    id: 'clear_board',
    icon: '✨',
    progress: () => 0,
    // В головоломках поле очищается всегда — там не считается.
    done: ({ game }) =>
      game.mode !== 'puzzle' && (game.lastMove?.lines ?? 0) > 0 && game.board.every((v) => v === EMPTY),
  },
  {
    id: 'games_10',
    icon: '🎯',
    progress: ({ stats }) => ratio(stats.gamesPlayed, 10),
    done: ({ stats }) => stats.gamesPlayed >= 10,
  },
  {
    id: 'games_50',
    icon: '🏆',
    progress: ({ stats }) => ratio(stats.gamesPlayed, 50),
    done: ({ stats }) => stats.gamesPlayed >= 50,
  },
  {
    id: 'total_lines_100',
    icon: '📏',
    progress: ({ stats }) => ratio(stats.linesCleared, 100),
    done: ({ stats }) => stats.linesCleared >= 100,
  },
  {
    id: 'total_lines_1000',
    icon: '🧱',
    progress: ({ stats }) => ratio(stats.linesCleared, 1000),
    done: ({ stats }) => stats.linesCleared >= 1000,
  },
];

/** Новые достижения, которых ещё нет в unlocked. */
export function newlyUnlocked(ctx: Context, unlocked: Partial<Record<AchievementId, number>>): AchievementId[] {
  return ACHIEVEMENTS.filter((a) => !unlocked[a.id] && a.done(ctx)).map((a) => a.id);
}

/** Статистика после хода; finished — партия закончилась (проигрыш или рестарт с очками). */
export function statsAfterMove(stats: Stats, game: GameState): Stats {
  const move = game.lastMove;
  return {
    ...stats,
    bestScore: game.mode === 'puzzle' ? stats.bestScore : Math.max(stats.bestScore, game.score),
    piecesPlaced: stats.piecesPlaced + (move ? 1 : 0),
    linesCleared: stats.linesCleared + (move?.lines ?? 0),
    bestCombo: Math.max(stats.bestCombo, move?.combo ?? 0),
    bestLinesAtOnce: Math.max(stats.bestLinesAtOnce, move?.lines ?? 0),
  };
}

export function statsAfterGame(stats: Stats, finalScore: number): Stats {
  return {
    ...stats,
    gamesPlayed: stats.gamesPlayed + 1,
    totalScore: stats.totalScore + finalScore,
    bestScore: Math.max(stats.bestScore, finalScore),
  };
}
