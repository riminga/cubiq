import { getLocales } from 'expo-localization';

import { getProfile, useProfile } from '@/state/profile';

import { STRINGS, type Lang, type StringKey } from './strings';

export type { StringKey } from './strings';

const RUSSIAN_SPEAKING = ['ru', 'uk', 'be', 'kk', 'ky', 'uz'];

function systemLang(): Lang {
  try {
    const code = getLocales()[0]?.languageCode ?? 'en';
    return RUSSIAN_SPEAKING.includes(code) ? 'ru' : 'en';
  } catch {
    return 'en';
  }
}

function resolveLang(setting: 'auto' | Lang): Lang {
  return setting === 'auto' ? systemLang() : setting;
}

/** Индекс формы: 0 — одна, 1 — несколько, 2 — много (русские правила; для английского 1 и 2 совпадают). */
function pluralIndex(n: number): 0 | 1 | 2 {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 0;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 1;
  return 2;
}

type Params = Record<string, string | number>;
export type Translate = (key: StringKey, params?: Params) => string;

function translator(lang: Lang): Translate {
  return (key, params) => {
    const entry = STRINGS[lang][key];
    let text: string;
    if (typeof entry === 'string') text = entry;
    else text = entry[pluralIndex(Number(params?.n ?? 0))];
    if (params) for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v));
    return text;
  };
}

export function useT(): Translate {
  return translator(resolveLang(useProfile().settings.language));
}

/** Для кода вне компонентов. */
export function t(key: StringKey, params?: Params): string {
  return translator(resolveLang(getProfile().settings.language))(key, params);
}
