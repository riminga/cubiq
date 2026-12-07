export type ThemeId = 'night' | 'ocean' | 'sunset' | 'morning';

export interface Theme {
  id: ThemeId;
  dark: boolean;
  background: string;
  board: string;
  emptyCell: string;
  card: string;
  text: string;
  textMuted: string;
  accent: string;
  button: string;
  buttonText: string;
  overlay: string;
  /** 7 цветов блоков; в клетках поля хранится индекс цвета. */
  palette: readonly string[];
}

export const THEMES: Record<ThemeId, Theme> = {
  night: {
    id: 'night',
    dark: true,
    background: '#10131C',
    board: '#1A1F2E',
    emptyCell: '#252B3D',
    card: '#1E2435',
    text: '#F4F6FB',
    textMuted: '#8A93AB',
    accent: '#FFD166',
    button: '#4D96FF',
    buttonText: '#FFFFFF',
    overlay: 'rgba(8,10,16,0.84)',
    palette: ['#FF6B6B', '#FFB347', '#9BE15D', '#2EC4B6', '#4D96FF', '#9D4EDD', '#FF70A6'],
  },
  ocean: {
    id: 'ocean',
    dark: true,
    background: '#0A1A27',
    board: '#102B42',
    emptyCell: '#183A57',
    card: '#14324C',
    text: '#EAF6FF',
    textMuted: '#7FA3BF',
    accent: '#5CE1E6',
    button: '#2E9BFF',
    buttonText: '#FFFFFF',
    overlay: 'rgba(5,14,22,0.84)',
    palette: ['#5CE1E6', '#2EC4B6', '#4D96FF', '#7B8CFF', '#9BE15D', '#FFD166', '#FF8FA3'],
  },
  sunset: {
    id: 'sunset',
    dark: true,
    background: '#24111C',
    board: '#371A2A',
    emptyCell: '#472436',
    card: '#3F1E30',
    text: '#FFF1F4',
    textMuted: '#BC8EA2',
    accent: '#FFB347',
    button: '#F2545B',
    buttonText: '#FFFFFF',
    overlay: 'rgba(20,8,14,0.84)',
    palette: ['#FF6B6B', '#FF9F45', '#FFD166', '#F15BB5', '#C77DFF', '#FF8FA3', '#FEE440'],
  },
  morning: {
    id: 'morning',
    dark: false,
    background: '#F4F1EA',
    board: '#E3DED3',
    emptyCell: '#D4CEC1',
    card: '#FFFFFF',
    text: '#23262F',
    textMuted: '#7A7466',
    accent: '#D9820B',
    button: '#3F6FF0',
    buttonText: '#FFFFFF',
    overlay: 'rgba(244,241,234,0.9)',
    palette: ['#F25F5C', '#F7A23B', '#62B841', '#1FB5A8', '#3F7CEC', '#8E5BD9', '#EE6AA7'],
  },
};

export const THEME_ORDER: ThemeId[] = ['night', 'ocean', 'sunset', 'morning'];
