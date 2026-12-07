import type { GameMode, GameState } from './game';
import { hashString, seededRng } from './random';

export type QuestKind =
  | 'lines'
  | 'pieces'
  | 'scoreOnce'
  | 'combo'
  | 'linesAtOnce'
  | 'games'
  | 'daily'
  | 'timed'
  | 'puzzle';

export interface QuestDef {
  id: string;
  kind: QuestKind;
  goal: number;
  icon: string;
  /** Задание выдаётся, только если этот режим открыт. */
  requires?: GameMode;
}

export const QUEST_POOL: QuestDef[] = [
  { id: 'lines_20', kind: 'lines', goal: 20, icon: '📏' },
  { id: 'lines_40', kind: 'lines', goal: 40, icon: '📏' },
  { id: 'pieces_50', kind: 'pieces', goal: 50, icon: '🧩' },
  { id: 'pieces_100', kind: 'pieces', goal: 100, icon: '🧩' },
  { id: 'score_800', kind: 'scoreOnce', goal: 800, icon: '⭐' },
  { id: 'score_1500', kind: 'scoreOnce', goal: 1500, icon: '🌟' },
  { id: 'combo_3', kind: 'combo', goal: 3, icon: '⚡' },
  { id: 'combo_5', kind: 'combo', goal: 5, icon: '⚡' },
  { id: 'multi_2', kind: 'linesAtOnce', goal: 2, icon: '💥' },
  { id: 'multi_3', kind: 'linesAtOnce', goal: 3, icon: '💥' },
  { id: 'games_3', kind: 'games', goal: 3, icon: '🎮' },
  { id: 'daily_1', kind: 'daily', goal: 1, icon: '📅', requires: 'daily' },
  { id: 'timed_1', kind: 'timed', goal: 1, icon: '⏱️', requires: 'timed' },
  { id: 'puzzle_2', kind: 'puzzle', goal: 2, icon: '🧠', requires: 'puzzle' },
];

export const QUESTS_PER_DAY = 3;
/** Подсказок за каждое выполненное задание. */
export const QUEST_REWARD = 1;

export interface QuestProgress {
  id: string;
  progress: number;
  done: boolean;
}

export interface DailyQuests {
  day: string;
  items: QuestProgress[];
}

export const questDef = (id: string) => QUEST_POOL.find((q) => q.id === id);

/** Три задания на день: одинаковые для дня, без повторов по типу. */
export function questsForDay(day: string, isOpen: (mode: GameMode) => boolean): DailyQuests {
  const rng = seededRng(hashString(`cubiq-quests-${day}`));
  const pool = QUEST_POOL.filter((q) => !q.requires || isOpen(q.requires));
  const items: QuestProgress[] = [];
  const kinds = new Set<QuestKind>();
  for (let guard = 0; items.length < QUESTS_PER_DAY && guard < 200; guard++) {
    const quest = pool[Math.floor(rng.next() * pool.length)];
    if (kinds.has(quest.kind)) continue;
    kinds.add(quest.kind);
    items.push({ id: quest.id, progress: 0, done: false });
  }
  return { day, items };
}

/** Что произошло в игре — из этого считается прогресс заданий. */
export type QuestEvent =
  | { type: 'move'; game: GameState }
  | { type: 'finish'; game: GameState };

function advance(kind: QuestKind, progress: number, event: QuestEvent): number {
  const { game } = event;
  const move = game.lastMove;
  const scoring = game.mode !== 'puzzle';
  if (event.type === 'move') {
    switch (kind) {
      case 'lines':
        return progress + (move?.lines ?? 0);
      case 'pieces':
        return progress + (move ? 1 : 0);
      case 'combo':
        return Math.max(progress, move?.combo ?? 0);
      case 'linesAtOnce':
        return Math.max(progress, move?.lines ?? 0);
      case 'scoreOnce':
        return scoring ? Math.max(progress, game.score) : progress;
      default:
        return progress;
    }
  }
  switch (kind) {
    case 'games':
      return scoring ? progress + 1 : progress;
    case 'daily':
      return game.mode === 'daily' ? progress + 1 : progress;
    case 'timed':
      return game.mode === 'timed' ? progress + 1 : progress;
    case 'puzzle':
      return game.mode === 'puzzle' && game.endReason === 'solved' ? progress + 1 : progress;
    default:
      return progress;
  }
}

/** Обновляет прогресс; возвращает новые задания и те, что только что выполнены. */
export function progressQuests(quests: DailyQuests, event: QuestEvent): { quests: DailyQuests; completed: string[] } {
  const completed: string[] = [];
  const items = quests.items.map((item) => {
    const def = questDef(item.id);
    if (!def || item.done) return item;
    const progress = Math.min(def.goal, advance(def.kind, item.progress, event));
    const done = progress >= def.goal;
    if (done) completed.push(item.id);
    return progress === item.progress ? item : { ...item, progress, done };
  });
  return { quests: { ...quests, items }, completed };
}
