import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProgressBar, Screen, ScreenHeader } from '@/components/ui';
import { questDef, QUEST_REWARD } from '@/game/quests';
import { useT } from '@/i18n';
import { useProfile } from '@/state/profile';
import { ensureQuests } from '@/state/progress';
import { useTheme } from '@/theme';

/** Сколько до полуночи по местному времени, в виде Ч:ММ. */
function untilMidnight(now: Date): string {
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const minutes = Math.max(0, Math.ceil((midnight.getTime() - now.getTime()) / 60_000));
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

export default function QuestsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const { quests, hints } = useProfile();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    ensureQuests();
    const timer = setInterval(() => {
      setNow(new Date());
      ensureQuests();
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const items = quests?.items ?? [];
  const allDone = items.length > 0 && items.every((q) => q.done);

  return (
    <Screen>
      <ScreenHeader title={t('quests')} backLabel={t('back')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.bank, { backgroundColor: theme.card }]}>
          <Text style={styles.bankIcon}>💡</Text>
          <View style={styles.body}>
            <Text style={[styles.bankTitle, { color: theme.text }]}>{t('hintsBank', { n: hints })}</Text>
            <Text style={[styles.muted, { color: theme.textMuted }]}>{t('questsReward')}</Text>
          </View>
        </View>

        <View style={styles.headerRow}>
          <Text style={[styles.section, { color: theme.textMuted }]}>{t('questsToday')}</Text>
          <Text style={[styles.section, { color: theme.textMuted }]}>{t('newIn', { time: untilMidnight(now) })}</Text>
        </View>

        {items.map((item) => {
          const def = questDef(item.id);
          if (!def) return null;
          return (
            <View key={item.id} style={[styles.quest, { backgroundColor: theme.card, opacity: item.done ? 0.75 : 1 }]}>
              <Text style={styles.questIcon}>{item.done ? '✅' : def.icon}</Text>
              <View style={styles.body}>
                <Text style={[styles.questTitle, { color: theme.text }]}>{t(`quest.${def.kind}`, { n: def.goal })}</Text>
                <View style={styles.progressRow}>
                  <View style={styles.bar}>
                    <ProgressBar value={item.progress / def.goal} />
                  </View>
                  <Text style={[styles.count, { color: theme.textMuted }]}>
                    {item.progress}/{def.goal}
                  </Text>
                </View>
              </View>
              <Text style={[styles.reward, { color: item.done ? theme.textMuted : theme.accent }]}>
                +{QUEST_REWARD} 💡
              </Text>
            </View>
          );
        })}

        {allDone && <Text style={[styles.done, { color: theme.accent }]}>🎉 {t('questsAllDone')}</Text>}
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
  bank: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 18,
    padding: 16,
  },
  bankIcon: {
    fontSize: 34,
  },
  bankTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  body: {
    flex: 1,
    gap: 4,
  },
  muted: {
    fontSize: 13,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  section: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  quest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 14,
  },
  questIcon: {
    fontSize: 28,
    width: 36,
    textAlign: 'center',
  },
  questTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bar: {
    flex: 1,
  },
  count: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  reward: {
    fontSize: 14,
    fontWeight: '800',
  },
  done: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 8,
  },
});
