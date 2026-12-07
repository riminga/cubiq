import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Screen, ScreenHeader } from '@/components/ui';
import { ACHIEVEMENTS } from '@/game/achievements';
import { useT, type StringKey } from '@/i18n';
import { useProfile } from '@/state/profile';
import { useTheme } from '@/theme';

export default function StatsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const { stats, achievements } = useProfile();

  const tiles: { label: StringKey; value: number | string }[] = [
    { label: 'stat.bestScore', value: stats.bestScore },
    { label: 'stat.gamesPlayed', value: stats.gamesPlayed },
    {
      label: 'stat.averageScore',
      value: stats.gamesPlayed ? Math.round(stats.totalScore / stats.gamesPlayed) : 0,
    },
    { label: 'stat.linesCleared', value: stats.linesCleared },
    { label: 'stat.piecesPlaced', value: stats.piecesPlaced },
    { label: 'stat.bestCombo', value: stats.bestCombo ? `×${stats.bestCombo}` : '—' },
    { label: 'stat.bestLinesAtOnce', value: stats.bestLinesAtOnce },
  ];
  const done = ACHIEVEMENTS.filter((a) => achievements[a.id]).length;

  return (
    <Screen>
      <ScreenHeader title={t('stats')} backLabel={t('back')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.tiles}>
          {tiles.map(({ label, value }) => (
            <View key={label} style={[styles.tile, { backgroundColor: theme.card }]}>
              <Text style={[styles.tileValue, { color: theme.text }]}>{value}</Text>
              <Text style={[styles.tileLabel, { color: theme.textMuted }]}>{t(label)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.achHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>{t('achievements')}</Text>
          <Text style={[styles.sectionTitle, { color: theme.accent }]}>
            {t('achievementsProgress', { done, total: ACHIEVEMENTS.length })}
          </Text>
        </View>

        {ACHIEVEMENTS.map((a) => {
          const unlocked = Boolean(achievements[a.id]);
          const progress = unlocked ? 1 : a.progress({ stats });
          return (
            <View key={a.id} style={[styles.ach, { backgroundColor: theme.card, opacity: unlocked ? 1 : 0.6 }]}>
              <Text style={[styles.achIcon, !unlocked && styles.locked]}>{unlocked ? a.icon : '🔒'}</Text>
              <View style={styles.achBody}>
                <Text style={[styles.achTitle, { color: theme.text }]}>{t(`ach.${a.id}.title` as const)}</Text>
                <Text style={[styles.achText, { color: theme.textMuted }]}>{t(`ach.${a.id}.text` as const)}</Text>
                {!unlocked && progress > 0 && (
                  <View style={[styles.bar, { backgroundColor: theme.emptyCell }]}>
                    <View style={[styles.barFill, { width: `${progress * 100}%`, backgroundColor: theme.accent }]} />
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 10,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  tileValue: {
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  achHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  ach: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 16,
    padding: 12,
  },
  achIcon: {
    fontSize: 30,
    width: 40,
    textAlign: 'center',
  },
  locked: {
    fontSize: 22,
  },
  achBody: {
    flex: 1,
    gap: 2,
  },
  achTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  achText: {
    fontSize: 13,
  },
  bar: {
    height: 6,
    borderRadius: 3,
    marginTop: 6,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
});
