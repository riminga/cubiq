/**
 * Детерминированный генератор (mulberry32). Состояние — одно 32-битное число,
 * поэтому его можно сохранить вместе с партией и продолжить ту же последовательность.
 */
export interface Rng {
  next: () => number;
  readonly state: number;
}

export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    get state() {
      return a;
    },
  };
}

/** Генератор на Math.random — для обычных партий. */
export const mathRng: Rng = { next: Math.random, state: 0 };

/** Хэш строки в 32-битное число (FNV-1a). */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Локальная дата в виде YYYY-MM-DD — ключ дня для заданий и ежедневного вызова. */
export function dayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
