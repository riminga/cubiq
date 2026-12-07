import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { playSound } from '@/audio/sounds';
import { Screen, ScreenHeader } from '@/components/ui';
import { dayKey } from '@/game/random';
import { useT } from '@/i18n';
import { useProfile, type RecordEntry } from '@/state/profile';
import { useTheme } from '@/theme';

type Tab = 'classic' | 'timed' | 'daily';
const TABS: Tab[] = ['classic', 'timed', 'daily'];

const pad = (n: number) => String(n).padStart(2, '0');
const formatDate = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
};
const formatDay = (day: string) => day.split('-').reverse().join('.');

const MEDALS = ['🥇', '🥈', '🥉'];

export default function RecordsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const { records } = useProfile();
  const [tab, setTab] = useState<Tab>('classic');
  const today = dayKey();

  const entryRow = (entry: RecordEntry, rank: number) => (
    <View key={`${entry.at}-${rank}`} style={[styles.row, { backgroundColor: theme.card }]}>
      <Text style={[styles.rank, { color: theme.textMuted }]}>{MEDALS[rank] ?? rank + 1}</Text>
      <View style={styles.body}>
        <Text style={[styles.score, { color: theme.text }]}>{entry.score}</Text>
        <Text style={[styles.details, { color: theme.textMuted }]}>
          {entry.at === 0
            ? t('recordOld')
            : [
                formatDate(entry.at),
                t('recordLines', { n: entry.lines }),
                entry.combo > 1 ? t('recordCombo', { n: entry.combo }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
        </Text>
      </View>
    </View>
  );

  const list = tab === 'daily' ? [] : records[tab];
  const bestDay = records.daily.reduce<(typeof records.daily)[number] | null>(
    (best, d) => (!best || d.score > best.score ? d : best),
    null,
  );

  return (
    <Screen>
      <ScreenHeader title={t('records')} backLabel={t('back')} onBack={() => router.back()} />
      <View style={styles.tabsWrap}>
        <View style={[styles.tabs, { backgroundColor: theme.card }]}>
          {TABS.map((id) => {
            const selected = tab === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  playSound('tap');
                  setTab(id);
                }}
                style={[styles.tab, selected && { backgroundColor: theme.button }]}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[styles.tabText, { color: selected ? theme.buttonText : theme.text }]}>
                  {t(`tab.${id}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {tab !== 'daily' &&
          (list.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textMuted }]}>{t('recordsEmpty')}</Text>
          ) : (
            list.map(entryRow)
          ))}

        {tab === 'daily' &&
          (records.daily.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textMuted }]}>{t('recordsEmpty')}</Text>
          ) : (
            <>
              {bestDay && (
                <View style={[styles.row, { backgroundColor: theme.card, borderColor: theme.accent, borderWidth: 2 }]}>
                  <Text style={styles.rank}>👑</Text>
                  <View style={styles.body}>
                    <Text style={[styles.score, { color: theme.text }]}>{bestDay.score}</Text>
                    <Text style={[styles.details, { color: theme.textMuted }]}>
                      {t('bestDay')} · {formatDay(bestDay.day)}
                    </Text>
                  </View>
                </View>
              )}
              <Text style={[styles.section, { color: theme.textMuted }]}>{t('dailyHistory')}</Text>
              {records.daily.map((d) => (
                <View key={d.day} style={[styles.row, { backgroundColor: theme.card }]}>
                  <Text style={[styles.rank, { color: theme.textMuted }]}>📅</Text>
                  <View style={styles.body}>
                    <Text style={[styles.score, { color: theme.text }]}>{d.score}</Text>
                    <Text style={[styles.details, { color: theme.textMuted }]}>
                      {d.day === today ? t('today') : formatDay(d.day)} · {t('recordLines', { n: d.lines })}
                    </Text>
                  </View>
                </View>
              ))}
            </>
          ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabsWrap: {
    paddingHorizontal: 16,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  tabs: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
  },
  content: {
    padding: 16,
    gap: 10,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rank: {
    fontSize: 22,
    fontWeight: '800',
    width: 34,
    textAlign: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  score: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  details: {
    fontSize: 13,
  },
  section: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 8,
  },
  empty: {
    textAlign: 'center',
    fontSize: 15,
    marginTop: 40,
  },
});
