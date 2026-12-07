import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { EMPTY_STATS, type AchievementId, type Stats } from '@/game/achievements';
import type { SavedGame } from '@/game/game';
import type { Lang } from '@/i18n/strings';
import type { ThemeId } from '@/theme/themes';

export interface Settings {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  theme: ThemeId;
  language: 'auto' | Lang;
}

export interface Profile {
  settings: Settings;
  stats: Stats;
  /** Время открытия каждого достижения. */
  achievements: Partial<Record<AchievementId, number>>;
  tutorialDone: boolean;
  /** Незаконченная партия; null — продолжать нечего. */
  saved: SavedGame | null;
}

const KEY = 'cubiq.profile.v1';
/** Ключ из первых версий, где хранился только рекорд. */
const LEGACY_BEST_KEY = 'cubiq.bestScore';

const DEFAULT_PROFILE: Profile = {
  settings: { sound: true, music: true, haptics: true, theme: 'night', language: 'auto' },
  stats: EMPTY_STATS,
  achievements: {},
  tutorialDone: false,
  saved: null,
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

/** Сбрасывает рекорд, статистику, достижения и партию; настройки остаются. */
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
      };
    } catch {
      // Повреждённые данные — начинаем с чистого профиля.
    }
    loaded = true;
    emit();
  })();
  return loading;
}
