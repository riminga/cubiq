import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';

import { initAudio, setAppActive, syncMusic } from '@/audio/sounds';
import { loadProfile, useProfile, useProfileLoaded } from '@/state/profile';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});
loadProfile();

export default function RootLayout() {
  const loaded = useProfileLoaded();
  const theme = useTheme();
  const musicOn = useProfile().settings.music;

  useEffect(() => {
    if (!loaded) return;
    SplashScreen.hideAsync().catch(() => {});
    initAudio().catch(() => {});
  }, [loaded]);

  useEffect(() => {
    syncMusic();
  }, [musicOn]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);

  if (!loaded) return <View style={{ flex: 1, backgroundColor: theme.background }} />;

  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: theme.background },
        }}
      />
    </>
  );
}
