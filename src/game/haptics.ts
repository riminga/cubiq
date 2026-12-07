import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import type { GameState } from './game';

/** Вибрация после хода: лёгкая — фигура встала, средняя/сильная — очищены линии, «ошибка» — конец игры. */
export function moveFeedback(next: GameState): void {
  if (Platform.OS === 'web') return;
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
  if (Platform.OS === 'web') return;
  Haptics.selectionAsync().catch(() => {});
}
