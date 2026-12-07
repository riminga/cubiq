import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { EMPTY_STATS, type AchievementId, type Stats } from '@/game/achievements';
import type { SavedGame } from '@/game/game';
import type { DailyQuests } from '@/game/quests';
import type { Lang } from '@/i18n/strings';
import type { ThemeId } from '@/theme/themes';

export interface Settings {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  theme: ThemeId;
  language: 'auto' | Lang;
}

export interface RecordEntry {
  score: number;
  lines: number;
  combo: number;
  /** Когда сыграна партия (мс); 0 — перенесено из старой версии. */
  at: number;
}

export interface DailyResult {
  day: string;
  score: number;
  lines: number;
}

export interface Records {
  /** Лучшие партии, по убыванию счёта. */
  classic: RecordEntry[];
  timed: RecordEntry[];
  /** Ежедневные вызовы, новые сверху. */
  daily: DailyResult[];
}

export interface DailyChallenge {
  day: string;
  /** Незаконченная попытка; null — ещё не начата или уже сыграна. */
  game: SavedGame | null;
  finished: boolean;
  score: number;
}

export interface Profile {
  settings: Settings;
  stats: Stats;
  /** Время открытия каждого достижения. */
  achievements: Partial<Record<AchievementId, number>>;
  tutorialDone: boolean;
  /** Незаконченная классическая партия; null — продолжать нечего. */
  saved: SavedGame | null;
  records: Records;
  daily: DailyChallenge | null;
  quests: DailyQuests | null;
  questsCompleted: number;
  /** Подсказки, заработанные в заданиях (сверх бесплатных в каждой партии). */
  hints: number;
  puzzles: { solved: number[] };
}

export const RECORDS_LIMIT = 10;

const KEY = 'cubiq.profile.v1';
/** Ключ из первых версий, где хранился только рекорд. */
const LEGACY_BEST_KEY = 'cubiq.bestScore';

const DEFAULT_PROFILE: Profile = {
  settings: { sound: true, music: true, haptics: true, theme: 'night', language: 'auto' },
  stats: EMPTY_STATS,
  achievements: {},
  tutorialDone: false,
  saved: null,
  records: { classic: [], timed: [], daily: [] },
  daily: null,
  quests: null,
  questsCompleted: 0,
  hints: 0,
  puzzles: { solved: [] },
};

let profile: Profile = DEFAULT_PROFILE;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProfile(): Profile {
  return profile;
}

export function useProfile(): Profile {
  return useSyncExternalStore(subscribe, getProfile, getProfile);
}

export function useProfileLoaded(): boolean {
  return useSyncExternalStore(subscribe, () => loaded, () => loaded);
}

// ── Сохранение: не чаще раза в 400 мс и сразу при уходе приложения в фон ──
let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    // Хранилище недоступно — играть можно и без сохранения.
  }
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 400);
}

AppState.addEventListener('change', (state) => {
  if (state !== 'active' && saveTimer) flush();
});

export function updateProfile(change: (p: Profile) => Profile) {
  profile = change(profile);
  emit();
  if (loaded) scheduleSave();
}

export function updateSettings(patch: Partial<Settings>) {
  updateProfile((p) => ({ ...p, settings: { ...p.settings, ...patch } }));
}

/** Сбрасывает рекорды, статистику, достижения, задания и партии; настройки остаются. */
export function resetProgress() {
  updateProfile((p) => ({ ...DEFAULT_PROFILE, settings: p.settings, tutorialDone: p.tutorialDone }));
}

let loading: Promise<void> | null = null;

export function loadProfile(): Promise<void> {
  loading ??= (async () => {
    try {
      const [raw, legacyBest] = await Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(LEGACY_BEST_KEY)]);
      const stored = raw ? (JSON.parse(raw) as Partial<Profile>) : {};
      const stats = { ...EMPTY_STATS, ...stored.stats };
      const legacy = Number(legacyBest);
      if (Number.isFinite(legacy) && legacy > stats.bestScore) stats.bestScore = Math.floor(legacy);
      // То, что успели изменить до окончания загрузки, накладываем поверх сохранённого.
      profile = {
        ...DEFAULT_PROFILE,
        ...stored,
        settings: { ...DEFAULT_PROFILE.settings, ...stored.settings },
        stats: { ...stats, bestScore: Math.max(stats.bestScore, profile.stats.bestScore) },
        achievements: { ...stored.achievements, ...profile.achievements },
        records: { ...DEFAULT_PROFILE.records, ...stored.records },
        puzzles: { ...DEFAULT_PROFILE.puzzles, ...stored.puzzles },
      };
      // До таблицы рекордов хранился только лучший счёт классики — переносим его в таблицу.
      if (profile.records.classic.length === 0 && profile.stats.bestScore > 0) {
        profile.records = {
          ...profile.records,
          classic: [{ score: profile.stats.bestScore, lines: 0, combo: 0, at: 0 }],
        };
      }
    } catch {
      // Повреждённые данные — начинаем с чистого профиля.
    }
    loaded = true;
    emit();
  })();
  return loading;
}
