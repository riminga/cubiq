import AsyncStorage from '@react-native-async-storage/async-storage';

const BEST_SCORE_KEY = 'blockblast.bestScore';

/** Рекорд с прошлых запусков; 0, если его нет или хранилище недоступно. */
export async function loadBestScore(): Promise<number> {
  try {
    const value = Number(await AsyncStorage.getItem(BEST_SCORE_KEY));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

export async function saveBestScore(score: number): Promise<void> {
  try {
    await AsyncStorage.setItem(BEST_SCORE_KEY, String(score));
  } catch {
    // Рекорд не критичен: если сохранить не вышло, игра продолжается.
  }
}
