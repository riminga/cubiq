import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { playSound, syncMusic } from '@/audio/sounds';
import { Block } from '@/components/game/block';
import { requirementText } from '@/components/requirement';
import { Button, Screen, ScreenHeader } from '@/components/ui';
import { isThemeOpen, THEME_REQUIREMENTS } from '@/game/unlocks';
import { useT, type StringKey } from '@/i18n';
import { getProfile, resetProgress, updateSettings, useProfile, type Settings } from '@/state/profile';
import { THEME_ORDER, THEMES, useTheme } from '@/theme';

const LANGUAGES: { id: Settings['language']; label: string | null }[] = [
  { id: 'auto', label: null },
  { id: 'ru', label: 'Русский' },
  { id: 'en', label: 'English' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const profile = useProfile();
  const { settings } = profile;
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  // Подтверждение сброса действует 4 секунды.
  useEffect(() => {
    if (!confirmReset) return;
    const timer = setTimeout(() => setConfirmReset(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmReset]);

  const toggles: { key: 'sound' | 'music' | 'haptics'; label: StringKey; icon: string }[] = [
    { key: 'sound', label: 'sound', icon: '🔊' },
    { key: 'music', label: 'music', icon: '🎵' },
    { key: 'haptics', label: 'haptics', icon: '📳' },
  ];

  return (
    <Screen>
      <ScreenHeader title={t('settings')} backLabel={t('back')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.section, { backgroundColor: theme.card }]}>
          {toggles.map(({ key, label, icon }) => (
            <View key={key} style={styles.toggleRow}>
              <Text style={[styles.rowText, { color: theme.text }]}>
                {icon}  {t(label)}
              </Text>
              <Switch
                value={settings[key]}
                onValueChange={(value) => {
                  updateSettings({ [key]: value });
                  if (key === 'music') syncMusic();
                  playSound('tap');
                }}
                trackColor={{ true: theme.button, false: theme.emptyCell }}
                thumbColor="#FFFFFF"
              />
            </View>
          ))}
        </View>

        <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>{t('theme')}</Text>
        <View style={styles.themes}>
          {THEME_ORDER.map((id) => {
            const th = THEMES[id];
            const selected = settings.theme === id;
            const open = isThemeOpen(profile, id);
            const req = THEME_REQUIREMENTS[id];
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled: !open }}
                disabled={!open}
                onPress={() => {
                  playSound('tap');
                  updateSettings({ theme: id });
                }}
                style={[
                  styles.themeCard,
                  { backgroundColor: th.background, borderColor: selected ? theme.accent : 'transparent' },
                ]}>
                <View style={[styles.themeBoard, { backgroundColor: th.board, opacity: open ? 1 : 0.35 }]}>
                  {th.palette.slice(0, 4).map((c) => (
                    <Block key={c} size={20} color={c} />
                  ))}
                </View>
                <Text style={[styles.themeName, { color: th.text }]}>
                  {open ? '' : '🔒 '}
                  {t(`theme.${id}` as const)}
                </Text>
                {!open && req && (
                  <Text style={[styles.themeReq, { color: th.textMuted }]}>{requirementText(t, profile, req)}</Text>
                )}
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>{t('language')}</Text>
        <View style={[styles.segment, { backgroundColor: theme.card }]}>
          {LANGUAGES.map(({ id, label }) => {
            const selected = settings.language === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  playSound('tap');
                  updateSettings({ language: id });
                }}
                style={[styles.segmentItem, selected && { backgroundColor: theme.button }]}>
                <Text style={[styles.segmentText, { color: selected ? theme.buttonText : theme.text }]}>
                  {label ?? t('languageAuto')}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Button label={`❓ ${t('howToPlay')}`} variant="secondary" onPress={() => router.push('/tutorial')} />

        <Button
          label={resetDone ? t('resetDone') : confirmReset ? t('resetConfirm') : t('resetProgress')}
          variant="secondary"
          onPress={() => {
            if (resetDone) return;
            if (!confirmReset) {
              setConfirmReset(true);
              return;
            }
            resetProgress();
            // Тема могла открываться за прогресс, который только что сброшен.
            if (!isThemeOpen(getProfile(), getProfile().settings.theme)) updateSettings({ theme: 'night' });
            setConfirmReset(false);
            setResetDone(true);
          }}
          style={confirmReset ? { backgroundColor: '#C0392B' } : undefined}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 12,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  section: {
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  rowText: {
    fontSize: 17,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 8,
  },
  themes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  themeCard: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: 3,
    padding: 12,
    alignItems: 'center',
    gap: 8,
  },
  themeBoard: {
    flexDirection: 'row',
    padding: 5,
    borderRadius: 8,
  },
  themeName: {
    fontSize: 15,
    fontWeight: '700',
  },
  themeReq: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  segment: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
