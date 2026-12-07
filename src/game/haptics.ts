import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { getProfile } from '@/state/profile';

import type { GameState } from './game';

const enabled = () => Platform.OS !== 'web' && getProfile().settings.haptics;

/** Вибрация после хода: лёгкая — фигура встала, средняя/сильная — очищены линии, «ошибка» — конец игры. */
export function moveFeedback(next: GameState): void {
  if (!enabled()) return;
  const lines = next.lastMove?.lines ?? 0;
  const run = next.over
    ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    : lines >= 2
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
      : lines === 1
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {
    // Нет вибромотора или вибрация отключена — не страшно.
  });
}

/** Короткий щелчок, когда фигуру взяли из лотка. */
export function pickFeedback(): void {
  if (!enabled()) return;
  Haptics.selectionAsync().catch(() => {});
}

/** Открыто достижение. */
export function successFeedback(): void {
  if (!enabled()) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
