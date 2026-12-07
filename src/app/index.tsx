import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Logo } from '@/components/logo';
import { Button, PopIn, Screen } from '@/components/ui';
import { newlyUnlocked, statsAfterGame } from '@/game/achievements';
import { useT } from '@/i18n';
import { getProfile, updateProfile, useProfile } from '@/state/profile';
import { useTheme } from '@/theme';

/** Бросаем сохранённую партию ради новой: засчитываем её в статистику, если были очки. */
function discardSaved() {
  const p = getProfile();
  if (!p.saved) return;
  const saved = p.saved;
  updateProfile((prev) => {
    if (saved.score === 0) return { ...prev, saved: null };
    const stats = statsAfterGame(prev.stats, saved.score);
    const unlocked = newlyUnlocked({ stats, game: { ...saved, best: stats.bestScore, lastMove: null } }, prev.achievements);
    const now = Date.now();
    return {
      ...prev,
      stats,
      saved: null,
      achievements: { ...prev.achievements, ...Object.fromEntries(unlocked.map((id) => [id, now])) },
    };
  });
}

export default function Menu() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const { saved, stats } = useProfile();
  const canContinue = saved !== null && !saved.over && saved.score > 0;

  return (
    <Screen style={styles.screen}>
      <View style={styles.top}>
        <Logo cell={44} />
        <Text style={[styles.title, { color: theme.text }]}>Cubiq</Text>
        {stats.bestScore > 0 && (
          <Text style={[styles.best, { color: theme.accent }]}>
            👑 {t('best')}: {stats.bestScore}
          </Text>
        )}
      </View>

      <View style={styles.buttons}>
        {canContinue ? (
          <>
            <PopIn>
              <Button label={`${t('continue')} · ${saved.score}`} onPress={() => router.push('/game')} />
            </PopIn>
            <Button
              label={t('newGame')}
              variant="secondary"
              onPress={() => {
                discardSaved();
                router.push('/game');
              }}
            />
          </>
        ) : (
          <PopIn>
            <Button
              label={t('play')}
              onPress={() => {
                discardSaved();
                router.push('/game');
              }}
            />
          </PopIn>
        )}
        <View style={styles.row}>
          <Button label={`📊 ${t('stats')}`} variant="secondary" onPress={() => router.push('/stats')} style={styles.half} />
          <Button label={`⚙️ ${t('settings')}`} variant="secondary" onPress={() => router.push('/settings')} style={styles.half} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 24,
  },
  top: {
    alignItems: 'center',
    gap: 14,
  },
  title: {
    fontSize: 54,
    fontWeight: '900',
    letterSpacing: 1,
  },
  best: {
    fontSize: 18,
    fontWeight: '700',
  },
  buttons: {
    alignSelf: 'stretch',
    maxWidth: 400,
    width: '100%',
    marginHorizontal: 'auto',
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  half: {
    flex: 1,
    paddingHorizontal: 8,
  },
});
