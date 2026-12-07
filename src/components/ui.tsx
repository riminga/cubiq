import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { playSound } from '@/audio/sounds';
import { useTheme } from '@/theme';

export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/** Экран с фоном темы и безопасными отступами. */
export function Screen({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const theme = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <SafeAreaView style={[styles.safe, style]}>{children}</SafeAreaView>
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  style?: ViewStyle;
}

export function Button({ label, onPress, variant = 'primary', style }: ButtonProps) {
  const theme = useTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        playSound('tap');
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: primary ? theme.button : theme.emptyCell },
        pressed && styles.pressed,
        style,
      ]}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.buttonText, { color: primary ? theme.buttonText : theme.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

interface IconButtonProps {
  icon: string;
  label: string;
  onPress: () => void;
  size?: number;
}

export function IconButton({ icon, label, onPress, size = 44 }: IconButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        playSound('tap');
        onPress();
      }}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.card },
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.iconText, { color: theme.text, fontSize: size * 0.45 }]}>{icon}</Text>
    </Pressable>
  );
}

/** Заголовок вложенного экрана с кнопкой «назад». */
export function ScreenHeader({ title, onBack, backLabel }: { title: string; onBack: () => void; backLabel: string }) {
  const theme = useTheme();
  return (
    <View style={styles.header}>
      <IconButton icon="‹" label={backLabel} onPress={onBack} />
      <Text style={[styles.headerTitle, { color: theme.text }]}>{title}</Text>
      <View style={{ width: 44 }} />
    </View>
  );
}

/** Полоска прогресса 0..1. */
export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: theme.emptyCell }]}>
      <View
        style={[
          styles.barFill,
          { width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: color ?? theme.accent },
        ]}
      />
    </View>
  );
}

/** Число, которое плавно «докручивается» до нового значения. */
export function AnimatedNumber({ value, style }: { value: number; style?: object }) {
  const [shown, setShown] = useState(value);
  const [anim] = useState(() => new Animated.Value(value));
  useEffect(() => {
    const id = anim.addListener(({ value: v }) => setShown(Math.round(v)));
    return () => anim.removeListener(id);
  }, [anim]);
  useEffect(() => {
    anim.stopAnimation();
    Animated.timing(anim, {
      toValue: value,
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [anim, value]);
  return <Text style={style}>{shown}</Text>;
}

/** Плавное появление: масштаб + прозрачность при монтировании. */
export function PopIn({ children, delay = 0, from = 0.6 }: { children: ReactNode; delay?: number; from?: number }) {
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(anim, {
      toValue: 1,
      delay,
      friction: 6,
      tension: 120,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [anim, delay]);
  return (
    <Animated.View
      style={{
        opacity: anim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
        transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }],
      }}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    // В вебе выделение текста запускает dragstart браузера и прерывает перетаскивание.
    userSelect: 'none',
  },
  safe: {
    flex: 1,
  },
  button: {
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 28,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.65,
    transform: [{ scale: 0.97 }],
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontWeight: '700',
    lineHeight: undefined,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  bar: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
});
