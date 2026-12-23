export type CFThemeName = 'dark' | 'light' | 'midnight' | 'ocean' | 'charcoal';

export interface CFThemePalette {
  id: CFThemeName;
  name: string;
  isDark: boolean;
  bgGradient: string;
  headerGradient: string;
  cardGradient: string;
  text: string;
  textSecondary: string;
  primary: string;
  success: string;
  warning: string;
  error: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  inputBg: string;
  tabBarBg: string;
}

export const CF_THEMES_LIST: { id: CFThemeName; name: string; bg: string; accent: string }[] = [
  { id: 'dark', name: 'داكن (بتروناس)', bg: '#003A2D', accent: '#00C9A7' },
  { id: 'light', name: 'فاتح', bg: '#E0F5F0', accent: '#00896F' },
  { id: 'midnight', name: 'منتصف الليل', bg: '#001E17', accent: '#00B894' },
  { id: 'ocean', name: 'محيط', bg: '#002E25', accent: '#00C9A7' },
  { id: 'charcoal', name: 'فحمي', bg: '#1A2E28', accent: '#00B894' },
];

export const CF_THEMES: Record<CFThemeName, CFThemePalette> = {
  dark: {
    id: 'dark',
    name: 'داكن (بتروناس)',
    isDark: true,
    bgGradient: 'linear-gradient(180deg, #007d70 0%, #00443d 42%, #001f1b 100%)',
    headerGradient: 'linear-gradient(135deg, #00A68A 0%, #007A65 100%)',
    cardGradient: 'linear-gradient(135deg, rgba(0, 166, 138, 0.34) 0%, rgba(0, 74, 62, 0.72) 100%)',
    text: '#E6FBF6',
    textSecondary: '#8CD1C5',
    primary: '#00C9A7',
    success: '#00D4A8',
    warning: '#FFB347',
    error: '#FF6B6B',
    surface: 'rgba(0, 48, 40, 0.78)',
    surfaceElevated: 'rgba(0, 70, 58, 0.88)',
    border: 'rgba(0, 201, 167, 0.22)',
    inputBg: 'rgba(0, 24, 20, 0.65)',
    tabBarBg: 'linear-gradient(180deg, rgba(0,60,48,0.92) 0%, rgba(0,32,26,0.97) 100%)',
  },
  light: {
    id: 'light',
    name: 'فاتح',
    isDark: false,
    bgGradient: 'linear-gradient(180deg, #d7f3ec 0%, #eefaf7 45%, #dff4ee 100%)',
    headerGradient: 'linear-gradient(135deg, #00A68A 0%, #007A65 100%)',
    cardGradient: 'linear-gradient(135deg, #009c82 0%, #006e5c 100%)',
    text: '#0A2E26',
    textSecondary: '#3D7268',
    primary: '#00896F',
    success: '#00A68A',
    warning: '#D97706',
    error: '#DC2626',
    surface: 'rgba(255, 255, 255, 0.92)',
    surfaceElevated: '#FFFFFF',
    border: 'rgba(0, 137, 111, 0.22)',
    inputBg: '#F1FAF7',
    tabBarBg: 'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(235,248,244,0.98) 100%)',
  },
  midnight: {
    id: 'midnight',
    name: 'منتصف الليل',
    isDark: true,
    bgGradient: 'linear-gradient(180deg, #005b50 0%, #002924 42%, #00110e 100%)',
    headerGradient: 'linear-gradient(135deg, #00896F 0%, #005846 100%)',
    cardGradient: 'linear-gradient(135deg, rgba(0, 137, 111, 0.28) 0%, rgba(0, 44, 36, 0.85) 100%)',
    text: '#D8F6EE',
    textSecondary: '#68B0A0',
    primary: '#00B894',
    success: '#00D4A8',
    warning: '#FFB347',
    error: '#FF6B6B',
    surface: 'rgba(0, 32, 24, 0.86)',
    surfaceElevated: 'rgba(0, 50, 38, 0.92)',
    border: 'rgba(0, 184, 148, 0.20)',
    inputBg: 'rgba(0, 16, 12, 0.72)',
    tabBarBg: 'linear-gradient(180deg, rgba(0,38,30,0.94) 0%, rgba(0,18,14,0.98) 100%)',
  },
  ocean: {
    id: 'ocean',
    name: 'محيط',
    isDark: true,
    bgGradient: 'linear-gradient(180deg, #008a7e 0%, #004640 42%, #00201d 100%)',
    headerGradient: 'linear-gradient(135deg, #00A68A 0%, #006E63 100%)',
    cardGradient: 'linear-gradient(135deg, rgba(0, 166, 138, 0.36) 0%, rgba(0, 68, 62, 0.76) 100%)',
    text: '#D8F7F1',
    textSecondary: '#73C4B8',
    primary: '#00C9A7',
    success: '#00D4A8',
    warning: '#FFB347',
    error: '#FF6B6B',
    surface: 'rgba(0, 42, 36, 0.80)',
    surfaceElevated: 'rgba(0, 64, 54, 0.90)',
    border: 'rgba(0, 201, 167, 0.24)',
    inputBg: 'rgba(0, 22, 18, 0.68)',
    tabBarBg: 'linear-gradient(180deg, rgba(0,52,44,0.92) 0%, rgba(0,26,22,0.97) 100%)',
  },
  charcoal: {
    id: 'charcoal',
    name: 'فحمي',
    isDark: true,
    bgGradient: 'linear-gradient(180deg, #27423c 0%, #142722 45%, #08120f 100%)',
    headerGradient: 'linear-gradient(135deg, #00B894 0%, #007A62 100%)',
    cardGradient: 'linear-gradient(135deg, rgba(0, 184, 148, 0.24) 0%, rgba(16, 34, 24, 0.88) 100%)',
    text: '#E0F2EC',
    textSecondary: '#7DA89A',
    primary: '#00B894',
    success: '#00D4A8',
    warning: '#FFB347',
    error: '#FF6B6B',
    surface: 'rgba(16, 34, 28, 0.84)',
    surfaceElevated: 'rgba(26, 48, 40, 0.92)',
    border: 'rgba(0, 184, 148, 0.22)',
    inputBg: 'rgba(8, 20, 16, 0.72)',
    tabBarBg: 'linear-gradient(180deg, rgba(16,34,28,0.94) 0%, rgba(8,18,14,0.98) 100%)',
  },
};
