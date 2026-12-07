import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

import { getProfile } from '@/state/profile';

const SOURCES = {
  pick: require('@/assets/sounds/pick.wav'),
  place: require('@/assets/sounds/place.wav'),
  clear: require('@/assets/sounds/clear.wav'),
  combo: require('@/assets/sounds/combo.wav'),
  gameover: require('@/assets/sounds/gameover.wav'),
  tap: require('@/assets/sounds/tap.wav'),
  achievement: require('@/assets/sounds/achievement.wav'),
};

export type SoundName = keyof typeof SOURCES;

const VOLUME: Record<SoundName, number> = {
  pick: 0.5,
  place: 0.7,
  clear: 0.8,
  combo: 0.85,
  gameover: 0.7,
  tap: 0.45,
  achievement: 0.8,
};

const MUSIC_VOLUME = 0.32;

let players: Partial<Record<SoundName, AudioPlayer>> | null = null;
let music: AudioPlayer | null = null;
let appActive = true;

/**
 * Создаёт плееры один раз. Звук не критичен — любые ошибки глотаем.
 *
 * На Android expo-audio молча не играет ничего, пока телефон в режиме вибрации/без звука,
 * если playsInSilentMode выключен, — а громкостью медиа там управляет отдельный ползунок.
 * На iOS оставляем уважение к переключателю «без звука», как принято в играх.
 */
export async function initAudio() {
  if (players) return;
  players = {};
  try {
    await setAudioModeAsync({
      playsInSilentMode: Platform.OS === 'android',
      interruptionMode: 'mixWithOthers',
    });
  } catch {
    // ignore
  }
  try {
    for (const name of Object.keys(SOURCES) as SoundName[]) {
      const player = createAudioPlayer(SOURCES[name]);
      player.volume = VOLUME[name];
      players[name] = player;
    }
    const track = createAudioPlayer(require('@/assets/sounds/music.wav'));
    track.loop = true;
    track.volume = MUSIC_VOLUME;
    // Команда play до загрузки файла может потеряться — повторяем, когда трек готов.
    let loaded = false;
    track.addListener('playbackStatusUpdate', (status) => {
      if (status.isLoaded && !loaded) {
        loaded = true;
        syncMusic();
      }
    });
    music = track;
  } catch {
    // Нет аудио на платформе — играем без звука.
  }
  syncMusic();
}

export function playSound(name: SoundName) {
  if (!getProfile().settings.sound) return;
  const player = players?.[name];
  if (!player) return;
  try {
    player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // ignore
  }
  // В браузере музыка может стартовать только после действия пользователя.
  syncMusic();
}

/** Включает или ставит на паузу музыку по настройке и состоянию приложения. */
export function syncMusic() {
  if (!music) return;
  const shouldPlay = appActive && getProfile().settings.music;
  try {
    if (shouldPlay && !music.playing) music.play();
    else if (!shouldPlay && music.playing) music.pause();
  } catch {
    // ignore
  }
}

export function setAppActive(active: boolean) {
  appActive = active;
  syncMusic();
}
