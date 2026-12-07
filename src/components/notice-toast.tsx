import { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { playSound } from '@/audio/sounds';
import { successFeedback } from '@/game/haptics';
import { useT } from '@/i18n';
import { shiftNotice, useCurrentNotice, type Notice } from '@/state/progress';
import { useTheme } from '@/theme';

import { USE_NATIVE_DRIVER } from './ui';

/** Плашка сверху экрана: достижение, задание, новый режим или тема. Показывает одну и вызывает onDone. */
export function NoticeToast({ notice, onDone }: { notice: Notice | null; onDone: () => void }) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!notice) return;
    anim.setValue(0);
    const run = Animated.sequence([
      Animated.delay(400),
      Animated.spring(anim, { toValue: 1, friction: 7, tension: 90, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.delay(2200),
      Animated.timing(anim, { toValue: 0, duration: 260, useNativeDriver: USE_NATIVE_DRIVER }),
    ]);
    const sound = setTimeout(() => {
      playSound('achievement');
      successFeedback();
    }, 450);
    run.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => {
      clearTimeout(sound);
      run.stop();
    };
    // onDone меняется каждый рендер; перезапускаем анимацию только при смене сообщения.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice?.id, anim]);

  if (!notice) return null;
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
        <Text style={styles.icon}>{notice.icon}</Text>
        <View style={styles.body}>
          <Text style={[styles.caption, { color: theme.accent }]}>{t(notice.caption)}</Text>
          <Text style={[styles.title, { color: theme.text }]}>{t(notice.title, notice.params)}</Text>
        </View>
      </View>
    </Animated.View>
  );
}

/** Показывает очередь сообщений из progress — рендерится один раз поверх навигации. */
export function NoticeHost() {
  const notice = useCurrentNotice();
  return <NoticeToast notice={notice} onDone={shiftNotice} />;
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
    maxWidth: '92%',
  },
  body: {
    flexShrink: 1,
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
