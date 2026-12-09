import type { UserRole } from '@/lib/types/domain';

export const FontFamilies = {
  regular: 'BricolageGrotesque_400Regular',
  medium: 'BricolageGrotesque_500Medium',
  semibold: 'BricolageGrotesque_600SemiBold',
  bold: 'BricolageGrotesque_700Bold',
  extrabold: 'BricolageGrotesque_800ExtraBold',
} as const;

export const Accents = {
  coral: '#FF6B5B',
  coralSoft: 'rgba(255, 107, 91, 0.18)',
  aqua: '#0EA5A4',
  aquaBright: '#2CC7B5',
  aquaSoft: 'rgba(14, 165, 164, 0.18)',
  violet: '#7C5CFF',
  violetSoft: 'rgba(124, 92, 255, 0.18)',
  sun: '#F59E0B',
  sunSoft: 'rgba(245, 158, 11, 0.20)',
  mint: '#10B981',
  mintSoft: 'rgba(16, 185, 129, 0.18)',
  amberAlert: '#D97706',
  danger: '#DC2626',
} as const;

export const Radii = {
  card: 26,
  cardLarge: 32,
  pill: 999,
  input: 20,
} as const;

export const Spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
} as const;

export interface ThemeTokens {
  isDark: boolean;
  bgBase: string;
  glassFill: string;
  glassFillElevated: string;
  glassFillPressed: string;
  specularStart: string;
  specularEnd: string;
  shadowColor: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  divider: string;
  tabDockFill: string;
  tabPebbleFill: string;
}

export const LightThemeTokens: ThemeTokens = {
  isDark: false,
  bgBase: '#F7F8FC',
  glassFill: 'rgba(255, 255, 255, 0.66)',
  glassFillElevated: 'rgba(255, 255, 255, 0.80)',
  glassFillPressed: 'rgba(255, 255, 255, 0.90)',
  specularStart: 'rgba(255, 255, 255, 0.95)',
  specularEnd: 'rgba(255, 255, 255, 0.28)',
  shadowColor: 'rgba(30, 41, 59, 0.12)',
  textPrimary: '#0F172A',     // >12:1 WCAG AAA on light glass
  textSecondary: '#334155',   // >7:1 WCAG AA+
  textMuted: '#475569',       // >5.2:1 WCAG AA
  divider: 'rgba(15, 23, 42, 0.08)',
  tabDockFill: 'rgba(255, 255, 255, 0.78)',
  tabPebbleFill: 'rgba(255, 255, 255, 0.92)',
};

export const DarkThemeTokens: ThemeTokens = {
  isDark: true,
  bgBase: '#0B1020',
  glassFill: 'rgba(20, 28, 48, 0.68)',
  glassFillElevated: 'rgba(28, 38, 64, 0.80)',
  glassFillPressed: 'rgba(38, 50, 82, 0.88)',
  specularStart: 'rgba(255, 255, 255, 0.34)',
  specularEnd: 'rgba(255, 255, 255, 0.06)',
  shadowColor: 'rgba(0, 0, 0, 0.45)',
  textPrimary: '#F8FAFC',     // >13:1 on dark glass
  textSecondary: '#CBD5E1',   // >8:1 WCAG AA+
  textMuted: '#94A3B8',       // >4.7:1 WCAG AA
  divider: 'rgba(248, 250, 252, 0.12)',
  tabDockFill: 'rgba(15, 23, 42, 0.78)',
  tabPebbleFill: 'rgba(255, 255, 255, 0.14)',
};

export type TimeOfDay = 'morning' | 'midday' | 'evening';

export function getTimeOfDay(date = new Date()): TimeOfDay {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'midday';
  return 'evening';
}

export function getAuroraPalette(
  role: UserRole | null,
  timeOfDay: TimeOfDay,
  isDark: boolean
): [string, string, string] {
  if (isDark) {
    if (timeOfDay === 'morning') return ['#3A1C2E', '#1F2A44', '#2C214A'];
    if (timeOfDay === 'midday') return ['#0F2E36', '#162844', '#1F214D'];
    return ['#1E1B3A', '#131D3B', '#2D1A3E'];
  }
  if (role === 'director') {
    if (timeOfDay === 'morning') return ['#FFE2D6', '#E5F7F4', '#ECE6FF'];
    if (timeOfDay === 'midday') return ['#D7F5F2', '#E8EEFF', '#FFF1D6'];
    return ['#E6E0FF', '#DCEEFF', '#FFE6EE'];
  }
  if (role === 'teacher') {
    if (timeOfDay === 'morning') return ['#FFE6DB', '#FFF3D6', '#DFF6F2'];
    if (timeOfDay === 'midday') return ['#D8F7F1', '#E3F2FD', '#F2E8FF'];
    return ['#E8E2FF', '#FFE6EB', '#DCF5F0'];
  }
  // Parent or unauthenticated
  if (timeOfDay === 'morning') return ['#FFDCD1', '#FFEED6', '#E4F7F4'];
  if (timeOfDay === 'midday') return ['#D9F6F2', '#E9F2FF', '#FFF3DF'];
  return ['#E7E1FF', '#F9E4F4', '#DDEEFF'];
}

