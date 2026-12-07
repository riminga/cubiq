import { useRouter, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { playSound } from '@/audio/sounds';
import { requirementProgress, requirementText } from '@/components/requirement';
import { ProgressBar, Screen, ScreenHeader } from '@/components/ui';
import type { GameMode } from '@/game/game';
import { PUZZLE_COUNT } from '@/game/puzzles';
import { isModeOpen, MODE_REQUIREMENTS } from '@/game/unlocks';
import { useT } from '@/i18n';
import { useProfile } from '@/state/profile';
import { dailyStatus, MODE_ICONS, modeBest } from '@/state/progress';
import { useTheme } from '@/theme';

const ORDER: GameMode[] = ['classic', 'timed', 'daily', 'puzzle'];

const ROUTES: Record<GameMode, Href> = {
  classic: '/game',
  timed: { pathname: '/game', params: { mode: 'timed' } },
  daily: { pathname: '/game', params: { mode: 'daily' } },
  puzzle: '/puzzles',
};

export default function ModesScreen() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const profile = useProfile();
  const daily = dailyStatus(profile);

  const status = (mode: GameMode): string | null => {
    switch (mode) {
      case 'classic':
      case 'timed': {
        const best = modeBest(profile, mode);
        return best > 0 ? `👑 ${best}` : null;
      }
      case 'daily':
        if (daily === 'finished') return `✅ ${t('dailyResult', { n: profile.daily?.score ?? 0 })}`;
        return daily === 'inProgress' ? `▶ ${t('continue')}` : null;
      case 'puzzle':
        return `🧩 ${t('achievementsProgress', { done: profile.puzzles.solved.length, total: PUZZLE_COUNT })}`;
    }
  };

  return (
    <Screen>
      <ScreenHeader title={t('modes')} backLabel={t('back')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        {ORDER.map((mode) => {
          const open = isModeOpen(profile, mode);
          const req = MODE_REQUIREMENTS[mode];
          const finishedToday = mode === 'daily' && daily === 'finished';
          const info = status(mode);
          return (
            <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityState={{ disabled: !open || finishedToday }}
              disabled={!open || finishedToday}
              onPress={() => {
                playSound('tap');
                router.push(ROUTES[mode]);
              }}
              style={({ pressed }) => [
                styles.card,
                { backgroundColor: theme.card, opacity: open ? (pressed ? 0.7 : 1) : 0.6 },
              ]}>
              <Text style={styles.icon}>{open ? MODE_ICONS[mode] : '🔒'}</Text>
              <View style={styles.body}>
                <Text style={[styles.title, { color: theme.text }]}>{t(`mode.${mode}`)}</Text>
                <Text style={[styles.text, { color: theme.textMuted }]}>{t(`mode.${mode}.text`)}</Text>
                {open && info && <Text style={[styles.status, { color: theme.accent }]}>{info}</Text>}
                {!open && req && (
                  <View style={styles.req}>
                    <Text style={[styles.status, { color: theme.text }]}>{requirementText(t, profile, req)}</Text>
                    <ProgressBar value={requirementProgress(profile, req)} />
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 12,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 18,
    padding: 16,
  },
  icon: {
    fontSize: 34,
    width: 44,
    textAlign: 'center',
  },
  body: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  text: {
    fontSize: 13,
  },
  status: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  req: {
    gap: 6,
  },
});
