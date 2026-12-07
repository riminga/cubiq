import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Logo } from '@/components/logo';
import { Button, PopIn, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { useProfile } from '@/state/profile';
import { discardSaved } from '@/state/progress';
import { useTheme } from '@/theme';

export default function Menu() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const { saved, stats, quests } = useProfile();
  const canContinue = saved !== null && !saved.over && saved.score > 0;
  const questsDone = quests?.items.filter((q) => q.done).length ?? 0;
  const questsTotal = quests?.items.length ?? 0;

  const playClassic = () => {
    discardSaved();
    router.push('/game');
  };

  return (
    <Screen style={styles.screen}>
      <View style={styles.top}>
        <Logo cell={40} />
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
            <Button label={t('newGame')} variant="secondary" onPress={playClassic} />
          </>
        ) : (
          <PopIn>
            <Button label={t('play')} onPress={playClassic} />
          </PopIn>
        )}
        <Button label={`🎮 ${t('modes')}`} variant="secondary" onPress={() => router.push('/modes')} />
        <View style={styles.row}>
          <Button
            label={`🎯 ${t('quests')} ${questsDone}/${questsTotal}`}
            variant="secondary"
            onPress={() => router.push('/quests')}
            style={styles.half}
          />
          <Button label={`🏆 ${t('records')}`} variant="secondary" onPress={() => router.push('/records')} style={styles.half} />
        </View>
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
    fontSize: 50,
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
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
    paddingHorizontal: 8,
  },
});
