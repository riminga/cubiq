import { useProfile } from '@/state/profile';

import { THEMES, type Theme } from './themes';

export type { Theme, ThemeId } from './themes';
export { THEME_ORDER, THEMES } from './themes';

export function useTheme(): Theme {
  return THEMES[useProfile().settings.theme] ?? THEMES.night;
}
