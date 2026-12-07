import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';

import { useTheme } from '@/theme';

import { Block } from './game/block';
import { USE_NATIVE_DRIVER } from './ui';

// Буква «C» из блоков 3×3 — как на иконке приложения.
const CELLS: [row: number, col: number, color: number][] = [
  [0, 0, 0],
  [0, 1, 1],
  [0, 2, 2],
  [1, 0, 6],
  [2, 0, 5],
  [2, 1, 4],
  [2, 2, 3],
];

/** Логотип: блоки по очереди «подпрыгивают» волной. */
export function Logo({ cell = 40 }: { cell?: number }) {
  const theme = useTheme();
  const [wave] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(wave, { toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER }),
    );
    loop.start();
    return () => loop.stop();
  }, [wave]);

  return (
    <View style={{ width: cell * 3, height: cell * 3 }}>
      {CELLS.map(([r, c, color], i) => {
        const start = (i / CELLS.length) * 0.6;
        const translateY = wave.interpolate({
          inputRange: [0, start, start + 0.12, start + 0.24, 1],
          outputRange: [0, 0, -cell * 0.18, 0, 0],
        });
        return (
          <Animated.View
            key={i}
            style={{ position: 'absolute', left: c * cell, top: r * cell, transform: [{ translateY }] }}>
            <Block size={cell} color={theme.palette[color]} />
          </Animated.View>
        );
      })}
    </View>
  );
}
