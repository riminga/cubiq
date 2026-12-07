import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { playSound } from '@/audio/sounds';
import { ProgressBar, Screen, ScreenHeader } from '@/components/ui';
import { PUZZLE_COUNT } from '@/game/puzzles';
import { useT } from '@/i18n';
import { useProfile } from '@/state/profile';
import { useTheme } from '@/theme';

const LEVELS = Array.from({ length: PUZZLE_COUNT }, (_, i) => i + 1);

export default function PuzzlesScreen() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const { puzzles } = useProfile();
  const solved = new Set(puzzles.solved);
  // Уровень открыт, если решён предыдущий.
  const isOpen = (level: number) => level === 1 || solved.has(level) || solved.has(level - 1);

  return (
    <Screen>
      <ScreenHeader title={t('mode.puzzle')} backLabel={t('back')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.summary, { backgroundColor: theme.card }]}>
          <Text style={[styles.summaryText, { color: theme.text }]}>
            🧩 {t('achievementsProgress', { done: solved.size, total: PUZZLE_COUNT })}
          </Text>
          <ProgressBar value={solved.size / PUZZLE_COUNT} />
          <Text style={[styles.hint, { color: theme.textMuted }]}>{t('mode.puzzle.text')}</Text>
        </View>

        <View style={styles.grid}>
          {LEVELS.map((level) => {
            const open = isOpen(level);
            const done = solved.has(level);
            return (
              <Pressable
                key={level}
                accessibilityRole="button"
                accessibilityLabel={t('level', { n: level })}
                accessibilityState={{ disabled: !open }}
                disabled={!open}
                onPress={() => {
                  playSound('tap');
                  router.push({ pathname: '/game', params: { mode: 'puzzle', level: String(level) } });
                }}
                style={({ pressed }) => [
                  styles.tile,
                  {
                    backgroundColor: done ? theme.button : theme.card,
                    opacity: open ? (pressed ? 0.7 : 1) : 0.45,
                  },
                ]}>
                <Text style={[styles.tileText, { color: done ? theme.buttonText : theme.text }]}>
                  {open ? level : '🔒'}
                </Text>
                {done && <Text style={[styles.check, { color: theme.buttonText }]}>✓</Text>}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 16,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  summary: {
    borderRadius: 18,
    padding: 16,
    gap: 8,
  },
  summaryText: {
    fontSize: 18,
    fontWeight: '800',
  },
  hint: {
    fontSize: 13,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tile: {
    width: '17%',
    flexGrow: 1,
    aspectRatio: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: {
    fontSize: 20,
    fontWeight: '800',
  },
  check: {
    position: 'absolute',
    right: 6,
    top: 3,
    fontSize: 12,
    fontWeight: '800',
  },
});
