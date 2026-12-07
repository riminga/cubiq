import type { Profile } from '@/state/profile';
import type { ThemeId } from '@/theme/themes';

import type { GameMode } from './game';

export type RequirementKind = 'games' | 'bestScore' | 'lines' | 'quests' | 'puzzles' | 'timedBest';

export interface Requirement {
  kind: RequirementKind;
  goal: number;
}

export const MODE_REQUIREMENTS: Record<GameMode, Requirement | null> = {
  classic: null,
  timed: { kind: 'games', goal: 2 },
  daily: { kind: 'bestScore', goal: 500 },
  puzzle: { kind: 'lines', goal: 25 },
};

export const THEME_REQUIREMENTS: Record<ThemeId, Requirement | null> = {
  night: null,
  ocean: null,
  sunset: null,
  morning: null,
  forest: { kind: 'quests', goal: 3 },
  candy: { kind: 'puzzles', goal: 5 },
  neon: { kind: 'timedBest', goal: 1000 },
  gold: { kind: 'bestScore', goal: 5000 },
};

export function requirementValue(profile: Profile, kind: RequirementKind): number {
  switch (kind) {
    case 'games':
      return profile.stats.gamesPlayed;
    case 'bestScore':
      return profile.stats.bestScore;
    case 'lines':
      return profile.stats.linesCleared;
    case 'quests':
      return profile.questsCompleted;
    case 'puzzles':
      return profile.puzzles.solved.length;
    case 'timedBest':
      return profile.records.timed[0]?.score ?? 0;
  }
}

const met = (profile: Profile, req: Requirement | null) => !req || requirementValue(profile, req.kind) >= req.goal;

export const isModeOpen = (profile: Profile, mode: GameMode) => met(profile, MODE_REQUIREMENTS[mode]);
export const isThemeOpen = (profile: Profile, theme: ThemeId) => met(profile, THEME_REQUIREMENTS[theme]);

export type Unlock = { type: 'mode'; id: GameMode } | { type: 'theme'; id: ThemeId };

/** Всё, что сейчас открыто, — чтобы сравнить «до» и «после» и объявить новое. */
export function openUnlocks(profile: Profile): Unlock[] {
  const modes = (Object.keys(MODE_REQUIREMENTS) as GameMode[])
    .filter((id) => MODE_REQUIREMENTS[id] && isModeOpen(profile, id))
    .map((id) => ({ type: 'mode' as const, id }));
  const themes = (Object.keys(THEME_REQUIREMENTS) as ThemeId[])
    .filter((id) => THEME_REQUIREMENTS[id] && isThemeOpen(profile, id))
    .map((id) => ({ type: 'theme' as const, id }));
  return [...modes, ...themes];
}
