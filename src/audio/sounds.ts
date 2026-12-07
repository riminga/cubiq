import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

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

/** Создаёт плееры один раз. Звук не критичен — любые ошибки глотаем. */
export function initAudio() {
  if (players) return;
  players = {};
  try {
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    for (const name of Object.keys(SOURCES) as SoundName[]) {
      const player = createAudioPlayer(SOURCES[name]);
      player.volume = VOLUME[name];
      players[name] = player;
    }
    music = createAudioPlayer(require('@/assets/sounds/music.wav'));
    music.loop = true;
    music.volume = MUSIC_VOLUME;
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
