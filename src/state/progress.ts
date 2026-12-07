import { useSyncExternalStore } from 'react';

import { ACHIEVEMENTS, newlyUnlocked, statsAfterGame, statsAfterMove } from '@/game/achievements';
import { FREE_HINTS, newDailyGame, restoreGame, saveGame, type GameMode, type GameState } from '@/game/game';
import { progressQuests, questDef, questsForDay, QUEST_REWARD, type QuestEvent } from '@/game/quests';
import { dayKey } from '@/game/random';
import { isModeOpen, openUnlocks } from '@/game/unlocks';
import type { StringKey } from '@/i18n';

import { getProfile, RECORDS_LIMIT, updateProfile, type Profile, type RecordEntry } from './profile';

/** Всплывающее сообщение: достижение, выполненное задание, открытый режим или тема. */
export interface Notice {
  id: number;
  icon: string;
  caption: StringKey;
  title: StringKey;
  params?: Record<string, number>;
}

export const MODE_ICONS: Record<GameMode, string> = {
  classic: '🧱',
  timed: '⏱️',
  daily: '📅',
  puzzle: '🧠',
};

let noticeId = 1;
const notice = (n: Omit<Notice, 'id'>): Notice => ({ ...n, id: noticeId++ });

// ── Очередь сообщений: показывается поверх любого экрана по одному ──
let noticeQueue: Notice[] = [];
const noticeListeners = new Set<() => void>();

function pushNotices(list: Notice[]) {
  if (list.length === 0) return;
  noticeQueue = [...noticeQueue, ...list];
  noticeListeners.forEach((l) => l());
}

export function shiftNotice() {
  noticeQueue = noticeQueue.slice(1);
  noticeListeners.forEach((l) => l());
}

function subscribeNotices(listener: () => void) {
  noticeListeners.add(listener);
  return () => noticeListeners.delete(listener);
}

export function useCurrentNotice(): Notice | null {
  return useSyncExternalStore(subscribeNotices, () => noticeQueue[0] ?? null, () => noticeQueue[0] ?? null);
}

/** Задания на сегодня; в новый день выдаются новые. */
export function ensureQuests() {
  const day = dayKey();
  if (getProfile().quests?.day === day) return;
  updateProfile((p) => ({ ...p, quests: questsForDay(day, (mode) => isModeOpen(p, mode)) }));
}

function applyQuestEvent(profile: Profile, event: QuestEvent, notices: Notice[]): Profile {
  if (!profile.quests) return profile;
  const { quests, completed } = progressQuests(profile.quests, event);
  for (const id of completed) {
    const def = questDef(id);
    if (def) {
      notices.push(
        notice({ icon: def.icon, caption: 'questDone', title: `quest.${def.kind}`, params: { n: def.goal } }),
      );
    }
  }
  return {
    ...profile,
    quests,
    questsCompleted: profile.questsCompleted + completed.length,
    hints: profile.hints + completed.length * QUEST_REWARD,
  };
}

function addRecord(list: RecordEntry[], entry: RecordEntry): RecordEntry[] {
  return [...list, entry].sort((a, b) => b.score - a.score || a.at - b.at).slice(0, RECORDS_LIMIT);
}

/** Итоги законченной (или брошенной с очками) партии. */
function applyFinish(profile: Profile, game: GameState, notices: Notice[]): Profile {
  let next = profile;
  if (game.mode === 'puzzle') {
    if (game.endReason === 'solved' && !next.puzzles.solved.includes(game.level)) {
      next = { ...next, puzzles: { solved: [...next.puzzles.solved, game.level].sort((a, b) => a - b) } };
    }
  } else {
    const entry = { score: game.score, lines: game.linesCleared, combo: game.maxCombo, at: Date.now() };
    const records = { ...next.records };
    if (game.mode === 'classic') records.classic = addRecord(records.classic, entry);
    if (game.mode === 'timed') records.timed = addRecord(records.timed, entry);
    if (game.mode === 'daily') {
      const day = next.daily?.day ?? dayKey();
      records.daily = [{ day, score: game.score, lines: game.linesCleared }, ...records.daily.filter((d) => d.day !== day)].slice(0, 60);
      next = { ...next, daily: { day, game: null, finished: true, score: game.score } };
    }
    next = { ...next, records, stats: statsAfterGame(next.stats, game.score) };
  }
  return applyQuestEvent(next, { type: 'finish', game }, notices);
}

/** Сохраняет незаконченную партию, чтобы её можно было продолжить. */
function applySaved(profile: Profile, game: GameState): Profile {
  if (game.mode === 'classic') return { ...profile, saved: game.over ? null : saveGame(game) };
  if (game.mode === 'daily') {
    const day = profile.daily?.day ?? dayKey();
    return { ...profile, daily: { day, game: game.over ? null : saveGame(game), finished: game.over, score: game.score } };
  }
  return profile;
}

/**
 * Применяет изменение к профилю, начисляет достижения и объявляет всё новое:
 * достижения, выполненные задания, открытые режимы и темы.
 */
function commit(game: GameState, change: (p: Profile, notices: Notice[]) => Profile): Notice[] {
  ensureQuests();
  const before = getProfile();
  const notices: Notice[] = [];
  let after = change(before, notices);

  const unlocked = newlyUnlocked({ stats: after.stats, game }, after.achievements);
  if (unlocked.length > 0) {
    const now = Date.now();
    after = { ...after, achievements: { ...after.achievements, ...Object.fromEntries(unlocked.map((id) => [id, now])) } };
    for (const id of unlocked) {
      const icon = ACHIEVEMENTS.find((a) => a.id === id)?.icon ?? '🏆';
      notices.push(notice({ icon, caption: 'achievementUnlocked', title: `ach.${id}.title` }));
    }
  }

  const wasOpen = new Set(openUnlocks(before).map((u) => `${u.type}:${u.id}`));
  for (const u of openUnlocks(after)) {
    if (wasOpen.has(`${u.type}:${u.id}`)) continue;
    notices.push(
      u.type === 'mode'
        ? notice({ icon: MODE_ICONS[u.id], caption: 'modeUnlocked', title: `mode.${u.id}` })
        : notice({ icon: '🎨', caption: 'themeUnlocked', title: `theme.${u.id}` }),
    );
  }

  updateProfile(() => after);
  pushNotices(notices);
  return notices;
}

/** Записывает ход: статистика, задания, сохранение партии и, если она кончилась, итоги. */
export function recordMove(game: GameState): Notice[] {
  return commit(game, (p, notices) => {
    let next: Profile = { ...p, stats: statsAfterMove(p.stats, game) };
    next = applyQuestEvent(next, { type: 'move', game }, notices);
    next = applySaved(next, game);
    if (game.over) next = applyFinish(next, game, notices);
    return next;
  });
}

/** Партия закончилась не ходом — например, вышло время. */
export function recordGameOver(game: GameState): Notice[] {
  return commit(game, (p, notices) => applyFinish(applySaved(p, game), game, notices));
}

/**
 * Партию бросили (рестарт или выход). Классику и «На время» с очками засчитываем,
 * ежедневный вызов остаётся сохранённым до конца дня, головоломку просто начнут заново.
 */
export function recordAbandon(game: GameState): Notice[] {
  if (game.over || game.mode === 'puzzle') return [];
  if (game.mode === 'daily') {
    updateProfile((p) => applySaved(p, game));
    return [];
  }
  if (game.score === 0) {
    if (game.mode === 'classic') updateProfile((p) => ({ ...p, saved: null }));
    return [];
  }
  return commit(game, (p, notices) => {
    const next = game.mode === 'classic' ? { ...p, saved: null } : p;
    return applyFinish(next, game, notices);
  });
}

/** Сохранённую классическую партию бросают ради новой — засчитываем её. */
export function discardSaved(): Notice[] {
  const saved = getProfile().saved;
  if (!saved) return [];
  const game = restoreGame(saved, getProfile().stats.bestScore);
  if (!game) {
    updateProfile((p) => ({ ...p, saved: null }));
    return [];
  }
  return recordAbandon(game);
}

export type DailyStatus = 'new' | 'inProgress' | 'finished';

export function dailyStatus(profile: Profile): DailyStatus {
  const today = profile.daily?.day === dayKey() ? profile.daily : null;
  if (!today) return 'new';
  if (today.finished) return 'finished';
  return today.game ? 'inProgress' : 'new';
}

/** Попытка ежедневного вызова на сегодня: продолжение или новая. */
export function dailyGame(): GameState {
  const p = getProfile();
  const day = dayKey();
  const best = p.records.daily.reduce((m, d) => Math.max(m, d.score), 0);
  if (p.daily?.day === day && p.daily.game) {
    const restored = restoreGame(p.daily.game, best);
    if (restored) return restored;
  }
  return newDailyGame(day, best);
}

/** Запоминает начатую сегодня попытку — чтобы её нельзя было переиграть, выйдя без хода. */
export function rememberDailyStart(game: GameState) {
  const p = getProfile();
  const day = dayKey();
  if (game.mode !== 'daily' || (p.daily?.day === day && (p.daily.game || p.daily.finished))) return;
  updateProfile((prev) => ({ ...prev, daily: { day, game: saveGame(game), finished: false, score: game.score } }));
}

/** Сколько подсказок доступно в партии: бесплатные + заработанные. */
export function hintsAvailable(game: GameState, profile: Profile): number {
  return Math.max(0, FREE_HINTS - game.hintsUsed) + profile.hints;
}

/** Тратит подсказку: сначала бесплатную, потом заработанную. false — подсказок нет. */
export function spendHint(game: GameState): boolean {
  if (game.hintsUsed < FREE_HINTS) return true;
  const p = getProfile();
  if (p.hints <= 0) return false;
  updateProfile((prev) => ({ ...prev, hints: prev.hints - 1 }));
  return true;
}

/** Лучший счёт режима — для «Рекорда» во время партии. */
export function modeBest(profile: Profile, mode: GameMode): number {
  if (mode === 'classic') return profile.records.classic[0]?.score ?? 0;
  if (mode === 'timed') return profile.records.timed[0]?.score ?? 0;
  if (mode === 'daily') return profile.records.daily.reduce((m, d) => Math.max(m, d.score), 0);
  return 0;
}
