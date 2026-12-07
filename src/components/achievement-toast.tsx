import { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ACHIEVEMENTS, type AchievementId } from '@/game/achievements';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

import { USE_NATIVE_DRIVER } from './ui';

/** Плашка «Достижение!» сверху экрана. Показывает одно достижение и вызывает onDone. */
export function AchievementToast({ id, onDone }: { id: AchievementId | null; onDone: () => void }) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!id) return;
    anim.setValue(0);
    const run = Animated.sequence([
      Animated.delay(400),
      Animated.spring(anim, { toValue: 1, friction: 7, tension: 90, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.delay(2200),
      Animated.timing(anim, { toValue: 0, duration: 260, useNativeDriver: USE_NATIVE_DRIVER }),
    ]);
    run.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => run.stop();
    // onDone меняется каждый рендер; перезапускаем анимацию только при смене достижения.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, anim]);

  if (!id) return null;
  const achievement = ACHIEVEMENTS.find((a) => a.id === id);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wrap,
        {
          top: insets.top + 10,
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-80, 0] }) }],
        },
      ]}>
      <View style={[styles.toast, { backgroundColor: theme.card, borderColor: theme.accent }]}>
        <Text style={styles.icon}>{achievement?.icon}</Text>
        <View>
          <Text style={[styles.caption, { color: theme.accent }]}>{t('achievementUnlocked')}</Text>
          <Text style={[styles.title, { color: theme.text }]}>{t(`ach.${id}.title` as const)}</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderWidth: 2,
  },
  icon: {
    fontSize: 30,
  },
  caption: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
});
