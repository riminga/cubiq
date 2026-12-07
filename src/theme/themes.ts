export type ThemeId = 'night' | 'ocean' | 'sunset' | 'morning' | 'forest' | 'candy' | 'neon' | 'gold';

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
  forest: {
    id: 'forest',
    dark: true,
    background: '#0E1912',
    board: '#16271C',
    emptyCell: '#203528',
    card: '#1A2E21',
    text: '#EEF7EF',
    textMuted: '#86A592',
    accent: '#C9E265',
    button: '#3FA34D',
    buttonText: '#FFFFFF',
    overlay: 'rgba(6,12,8,0.84)',
    palette: ['#E76F51', '#F4A261', '#E9C46A', '#8AB17D', '#2A9D8F', '#6C9BD2', '#B07BC6'],
  },
  candy: {
    id: 'candy',
    dark: false,
    background: '#FFF0F6',
    board: '#FBDDEB',
    emptyCell: '#F3C6DA',
    card: '#FFFFFF',
    text: '#3A2340',
    textMuted: '#9A7591',
    accent: '#E8368F',
    button: '#A14CF0',
    buttonText: '#FFFFFF',
    overlay: 'rgba(255,240,246,0.9)',
    palette: ['#FF5FA2', '#FF9A62', '#FFC93C', '#5FD3A0', '#4FB8E6', '#9F7AEA', '#F06CC0'],
  },
  neon: {
    id: 'neon',
    dark: true,
    background: '#07060F',
    board: '#110F22',
    emptyCell: '#1C1936',
    card: '#16132B',
    text: '#F5F3FF',
    textMuted: '#8B86B5',
    accent: '#39FF14',
    button: '#FF2E97',
    buttonText: '#FFFFFF',
    overlay: 'rgba(4,3,10,0.86)',
    palette: ['#FF2E97', '#FF8A00', '#FFE600', '#39FF14', '#00E5FF', '#7A5CFF', '#FF4DFF'],
  },
  gold: {
    id: 'gold',
    dark: true,
    background: '#14110A',
    board: '#211C10',
    emptyCell: '#2F2816',
    card: '#29220F',
    text: '#FFF8E6',
    textMuted: '#B3A47A',
    accent: '#FFD54A',
    button: '#C9971C',
    buttonText: '#1A1405',
    overlay: 'rgba(10,8,4,0.86)',
    palette: ['#FFD54A', '#F28C28', '#E85D4A', '#7FC8A9', '#5DA9E9', '#B48EDA', '#F2E8CF'],
  },
};

export const THEME_ORDER: ThemeId[] = ['night', 'ocean', 'sunset', 'morning', 'forest', 'candy', 'neon', 'gold'];
