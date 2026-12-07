import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { playSound } from '@/audio/sounds';
import { useT } from '@/i18n';
import { useTheme, type Theme } from '@/theme';

import { Block, EmptyCell } from './game/block';
import { Button, USE_NATIVE_DRIVER } from './ui';

const MINI = 5;
const CELL = 30;

function useLoop(duration: number) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.delay(500),
        Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.delay(300),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [value, duration]);
  return value;
}

/** Мини-поле 5×5: filled — индексы занятых клеток с цветом. */
function MiniBoard({ theme, filled, children }: { theme: Theme; filled: Map<number, number>; children?: React.ReactNode }) {
  return (
    <View style={[styles.mini, { backgroundColor: theme.board }]}>
      {Array.from({ length: MINI * MINI }, (_, i) => (
        <View key={i} style={{ width: CELL, height: CELL }}>
          {filled.has(i) ? (
            <Block size={CELL} color={theme.palette[filled.get(i)!]} />
          ) : (
            <EmptyCell size={CELL} color={theme.emptyCell} />
          )}
        </View>
      ))}
      {children}
    </View>
  );
}

/** Шаг 1: фигура едет из лотка на поле. */
function DragDemo({ theme }: { theme: Theme }) {
  const v = useLoop(1100);
  const filled = new Map([[20, 3], [21, 3], [15, 1], [24, 5]]);
  const piece = [
    [0, 0],
    [0, 1],
    [1, 0],
  ];
  return (
    <MiniBoard theme={theme} filled={filled}>
      <Animated.View
        style={{
          position: 'absolute',
          left: 6 + CELL,
          top: 6 + CELL,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [CELL * 4.5, 0] }) },
            { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [CELL * 1.5, 0] }) },
          ],
        }}>
        {piece.map(([r, c]) => (
          <View key={`${r}${c}`} style={{ position: 'absolute', left: c * CELL, top: r * CELL }}>
            <Block size={CELL} color={theme.palette[4]} />
          </View>
        ))}
        <Text style={[styles.hand, { left: CELL * 0.6, top: CELL * 0.9 }]}>👆</Text>
      </Animated.View>
    </MiniBoard>
  );
}

/** Шаг 2: строка заполняется и исчезает. */
function LineDemo({ theme }: { theme: Theme }) {
  const v = useLoop(900);
  const filled = new Map([[10, 0], [11, 1], [13, 2], [14, 4], [3, 5], [22, 6]]);
  return (
    <MiniBoard theme={theme} filled={filled}>
      {/* Последний блок встаёт на место */}
      <Animated.View
        style={{
          position: 'absolute',
          left: 6 + CELL * 2,
          top: 6 + CELL * 2,
          opacity: v.interpolate({ inputRange: [0, 0.5, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 0.5], outputRange: [1.6, 1], extrapolate: 'clamp' }) }],
        }}>
        <Block size={CELL} color={theme.palette[3]} />
      </Animated.View>
      {/* Вспышка строки */}
      <Animated.View
        style={{
          position: 'absolute',
          left: 6,
          top: 6 + CELL * 2,
          width: CELL * MINI,
          height: CELL,
          borderRadius: 6,
          backgroundColor: '#FFFFFF',
          opacity: v.interpolate({ inputRange: [0, 0.55, 0.7, 1], outputRange: [0, 0, 0.9, 0] }),
        }}
      />
    </MiniBoard>
  );
}

/** Шаг 3: нарастающий множитель серии. */
function ComboDemo({ theme }: { theme: Theme }) {
  const v = useLoop(1500);
  return (
    <View style={styles.comboRow}>
      {[1, 2, 3].map((n, i) => (
        <Animated.View
          key={n}
          style={{
            alignItems: 'center',
            gap: 8,
            opacity: v.interpolate({ inputRange: [0, i * 0.3, i * 0.3 + 0.15, 1], outputRange: [0.25, 0.25, 1, 1] }),
            transform: [
              { scale: v.interpolate({ inputRange: [0, i * 0.3, i * 0.3 + 0.15, 1], outputRange: [0.8, 0.8, 1.1, 1] }) },
            ],
          }}>
          <View style={{ flexDirection: 'row' }}>
            {Array.from({ length: n }, (_, k) => (
              <Block key={k} size={22} color={theme.palette[(i * 2 + k) % theme.palette.length]} />
            ))}
          </View>
          <Text style={[styles.combo, { color: theme.accent }]}>×{n}</Text>
        </Animated.View>
      ))}
    </View>
  );
}

const STEPS = [
  { title: 'tutorial.1.title', text: 'tutorial.1.text', Demo: DragDemo },
  { title: 'tutorial.2.title', text: 'tutorial.2.text', Demo: LineDemo },
  { title: 'tutorial.3.title', text: 'tutorial.3.text', Demo: ComboDemo },
] as const;

/** Обучение из трёх шагов. Показывается поверх игры при первом запуске и из настроек. */
export function Tutorial({ onDone }: { onDone: () => void }) {
  const theme = useTheme();
  const t = useT();
  const [step, setStep] = useState(0);
  const { title, text, Demo } = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <View style={styles.demo} key={step}>
          <Demo theme={theme} />
        </View>
        <Text style={[styles.title, { color: theme.text }]}>{t(title)}</Text>
        <Text style={[styles.text, { color: theme.textMuted }]}>{t(text)}</Text>
        <View style={styles.dots}>
          {STEPS.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, { backgroundColor: i === step ? theme.accent : theme.emptyCell }]}
            />
          ))}
        </View>
        <Button
          label={last ? t('gotIt') : t('next')}
          onPress={() => (last ? onDone() : setStep(step + 1))}
          style={styles.button}
        />
        {!last && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              playSound('tap');
              onDone();
            }}
            hitSlop={10}>
            <Text style={[styles.skip, { color: theme.textMuted }]}>{t('skip')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    width: '100%',
    maxWidth: 380,
  },
  demo: {
    height: CELL * MINI + 12,
    justifyContent: 'center',
    marginBottom: 8,
  },
  mini: {
    width: CELL * MINI + 12,
    height: CELL * MINI + 12,
    padding: 6,
    borderRadius: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  hand: {
    position: 'absolute',
    fontSize: 30,
  },
  comboRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 22,
  },
  combo: {
    fontSize: 26,
    fontWeight: '900',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  text: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  button: {
    alignSelf: 'stretch',
  },
  skip: {
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 4,
  },
});
