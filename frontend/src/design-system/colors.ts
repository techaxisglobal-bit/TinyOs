import type { UserRole } from '@/lib/types/domain';

/**
 * TinyOs Unified Color & Theme Palette ("Lavender Cloud")
 * Preserves brand Deep Navy (#292747), Violet (#9588D9), Lavender (#C9C0F0), Blush Pink (#F3C9D5),
 * and Cloud White (#F8F6FC) with pure OLED black (#000000) dark mode surfaces (#0B0B0F - #15151C).
 */
export const Palette = {
  // Core brand colors
  deepNavy: '#292747',
  violet: '#9588D9',
  lavender: '#C9C0F0',
  blushPink: '#F3C9D5',
  cloudWhite: '#F8F6FC',

  // Light tints & shades
  pureWhite: '#FFFFFF',
  pureBlack: '#000000',
  cloudSoft: '#F1EDF9',
  lavenderSoft: '#ECE8FA',
  lavenderTrack: '#DDD6F7',
  violetRich: '#7D70C7',
  violetDeep: '#5E51A8',
  violetTint: 'rgba(149, 136, 217, 0.14)',
  violetShadow: 'rgba(149, 136, 217, 0.20)',
  blushSoft: '#F9E6EC',
  blushDeep: '#9E4B69',
  blushDangerDark: '#7E3752',
  navyMuted: '#534F7D',
  navySubtle: '#6B6794',

  // Pure black dark mode elevated surfaces (#000000 base, #0B0B0F -> #15151C -> #1D1D27)
  obsidianBlack: '#000000',
  obsidianDock: '#0B0B0F',
  obsidianCard: '#111117',
  obsidianElevated: '#15151C',
  obsidianPressed: '#1D1D27',
  obsidianBorder: '#242334',
  obsidianLavender: '#171426',
  obsidianBlush: '#24131D',
  obsidianBlushStrong: '#331828',

  // Accessible financial ledger colors (WCAG AA on Light card #FFFFFF / #F8F6FC and Dark card #111117 / #15151C)
  lightDebitText: '#B91C1C',
  lightCreditText: '#157347',
  darkDebitText: '#FF6B6B',
  darkCreditText: '#7AE2B8',

  // Accessible dark mode brand text/icon colors (>6:1 to 17:1 contrast on #000000 / #15151C)
  darkTextSecondary: '#D4CDF4',
  darkTextMuted: '#A8A0CB',
  darkVioletText: '#B8AEF0',
  darkBlushText: '#F5ACC5',
  darkSuccessText: '#7AE2B8',
  darkWarningText: '#F5C469',

  // Legacy surface aliases tuned cleanly for pure-black dark mode
  navySurface: '#111117',
  navyElevated: '#15151C',
  navyDeep: '#000000',
} as const;

export const Accents = {
  violet: Palette.violet,
  violetDeep: Palette.violetDeep,
  violetRich: Palette.violetRich,
  violetSoft: Palette.violetTint,
  lavender: Palette.lavender,
  lavenderSoft: Palette.lavenderSoft,
  blush: Palette.blushPink,
  blushSoft: Palette.blushSoft,
  blushDeep: Palette.blushDeep,
  navy: Palette.deepNavy,
  cloud: Palette.cloudWhite,

  // Mapped semantic aliases
  coral: Palette.blushDeep,
  coralSoft: Palette.blushSoft,
  aqua: Palette.violet,
  aquaBright: Palette.lavender,
  aquaSoft: Palette.lavenderSoft,
  sun: Palette.violetDeep,
  sunSoft: Palette.lavenderSoft,
  mint: Palette.violet,
  mintSoft: Palette.lavenderSoft,
  amberAlert: Palette.blushDeep,
  danger: Palette.blushDeep,
} as const;

export interface ThemeColors {
  isDark: boolean;

  // Screen & surface hierarchy
  background: string;
  bgBase: string;
  bgElevated: string;
  surfaceDock: string;
  surface: string;
  surfaceElevated: string;
  surfacePressed: string;
  surfaceTintedLavender: string;
  surfaceTintedBlush: string;
  surfaceBlushStrong: string;
  surfaceWarning: string;
  surfaceSuccess: string;

  // Cards & glass layers
  cardBg: string;
  cardBorder: string;
  glassFill: string;
  glassFillElevated: string;
  glassFillPressed: string;
  glassFillOpaque: string;
  specularStart: string;
  specularMid: string;
  specularEnd: string;
  pressOverlay: string;
  shadowColor: string;

  // Typography & contrast
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnViolet: string;
  textOnVioletMuted: string;
  textOnBlush: string;
  textOnBrightBlush: string;
  tintedLavenderText: string;
  tintedLavenderMuted: string;
  tintedBlushText: string;
  tintedBlushMuted: string;
  linkText: string;

  // Brand & status tokens tuned for current theme
  brandPrimary: string;
  brandPrimaryRich: string;
  brandPrimaryText: string;
  brandLavender: string;
  brandPink: string;
  brandPinkText: string;
  statusSuccess: string;
  statusWarning: string;
  statusDanger: string;
  debit: string;
  credit: string;

  // Controls, chrome, overlays
  divider: string;
  borderSubtle: string;
  progressTrack: string;
  chipBg: string;
  chipText: string;
  chipBorder: string;
  tabDockFill: string;
  tabDockFillOpaque: string;
  tabPebbleFill: string;
  tabInactiveColor: string;
  sidebarBg: string;
  inputBg: string;
  backdrop: string;
  sheetBackdrop: string;
  mediaBackdrop: string;
  mediaControlBg: string;
  toastBg: string;
  toastText: string;
  switchTrackFalse: string;
  switchTrackTrue: string;

  // Gradients
  gradientPrimary: [string, string];
  gradientSecondary: [string, string];
  gradientBlush: [string, string];
  gradientDanger: [string, string];
  gradientSplash: [string, string, string];
  skeletonShimmer: [string, string, string];
}

export const LightColors: ThemeColors = {
  isDark: false,
  background: Palette.cloudWhite,
  bgBase: Palette.cloudWhite,
  bgElevated: Palette.pureWhite,
  surfaceDock: Palette.pureWhite,
  surface: 'rgba(255, 255, 255, 0.90)',
  surfaceElevated: Palette.pureWhite,
  surfacePressed: Palette.lavenderSoft,
  surfaceTintedLavender: Palette.lavenderSoft,
  surfaceTintedBlush: Palette.blushSoft,
  surfaceBlushStrong: Palette.blushPink,
  surfaceWarning: 'rgba(245, 158, 11, 0.16)',
  surfaceSuccess: 'rgba(16, 185, 129, 0.14)',

  cardBg: 'rgba(255, 255, 255, 0.92)',
  cardBorder: Palette.lavenderSoft,
  glassFill: 'rgba(255, 255, 255, 0.80)',
  glassFillElevated: 'rgba(255, 255, 255, 0.94)',
  glassFillPressed: Palette.lavenderSoft,
  glassFillOpaque: Palette.pureWhite,
  specularStart: 'rgba(201, 192, 240, 0.55)',
  specularMid: 'rgba(255, 255, 255, 0.08)',
  specularEnd: 'rgba(201, 192, 240, 0.18)',
  pressOverlay: 'rgba(255, 255, 255, 0.36)',
  shadowColor: Palette.violetShadow,

  textPrimary: Palette.deepNavy,
  textSecondary: Palette.navyMuted,
  textMuted: Palette.navySubtle,
  textOnViolet: Palette.pureWhite,
  textOnVioletMuted: 'rgba(255, 255, 255, 0.88)',
  textOnBlush: Palette.deepNavy,
  textOnBrightBlush: Palette.deepNavy,
  tintedLavenderText: Palette.deepNavy,
  tintedLavenderMuted: Palette.navyMuted,
  tintedBlushText: Palette.deepNavy,
  tintedBlushMuted: Palette.navyMuted,
  linkText: Palette.violetDeep,

  brandPrimary: Palette.violet,
  brandPrimaryRich: Palette.violetRich,
  brandPrimaryText: Palette.violetDeep,
  brandLavender: Palette.lavender,
  brandPink: Palette.blushPink,
  brandPinkText: Palette.blushDeep,
  statusSuccess: Palette.violetDeep,
  statusWarning: Palette.blushDeep,
  statusDanger: Palette.blushDeep,
  debit: Palette.lightDebitText,
  credit: Palette.lightCreditText,

  divider: 'rgba(41, 39, 71, 0.09)',
  borderSubtle: Palette.lavender,
  progressTrack: Palette.lavender,
  chipBg: Palette.lavenderSoft,
  chipText: Palette.deepNavy,
  chipBorder: Palette.lavender,
  tabDockFill: 'rgba(248, 246, 252, 0.90)',
  tabDockFillOpaque: Palette.pureWhite,
  tabPebbleFill: Palette.violet,
  tabInactiveColor: Palette.deepNavy,
  sidebarBg: 'rgba(248, 246, 252, 0.96)',
  inputBg: Palette.cloudWhite,
  backdrop: 'rgba(41, 39, 71, 0.45)',
  sheetBackdrop: 'rgba(41, 39, 71, 0.42)',
  mediaBackdrop: 'rgba(10, 15, 30, 0.90)',
  mediaControlBg: 'rgba(255, 255, 255, 0.18)',
  toastBg: Palette.deepNavy,
  toastText: Palette.cloudWhite,
  switchTrackFalse: Palette.lavender,
  switchTrackTrue: Palette.violet,

  gradientPrimary: [Palette.violet, Palette.violetRich],
  gradientSecondary: [Palette.lavenderSoft, Palette.lavender],
  gradientBlush: [Palette.blushPink, Palette.blushSoft],
  gradientDanger: [Palette.blushDeep, Palette.blushDangerDark],
  gradientSplash: [Palette.lavender, Palette.lavenderSoft, Palette.cloudWhite],
  skeletonShimmer: [Palette.lavender, Palette.cloudWhite, Palette.lavender],
};

export const DarkColors: ThemeColors = {
  isDark: true,
  background: Palette.obsidianBlack,
  bgBase: Palette.obsidianBlack,
  bgElevated: Palette.obsidianElevated,
  surfaceDock: Palette.obsidianDock,
  surface: Palette.obsidianCard,
  surfaceElevated: Palette.obsidianElevated,
  surfacePressed: Palette.obsidianPressed,
  surfaceTintedLavender: Palette.obsidianLavender,
  surfaceTintedBlush: Palette.obsidianBlush,
  surfaceBlushStrong: Palette.obsidianBlushStrong,
  surfaceWarning: 'rgba(245, 196, 105, 0.16)',
  surfaceSuccess: 'rgba(122, 226, 184, 0.16)',

  cardBg: Palette.obsidianCard,
  cardBorder: 'rgba(201, 192, 240, 0.16)',
  glassFill: 'rgba(17, 17, 23, 0.92)',
  glassFillElevated: Palette.obsidianElevated,
  glassFillPressed: Palette.obsidianPressed,
  glassFillOpaque: Palette.obsidianCard,
  specularStart: 'rgba(201, 192, 240, 0.24)',
  specularMid: 'rgba(201, 192, 240, 0.04)',
  specularEnd: 'rgba(201, 192, 240, 0.08)',
  pressOverlay: 'rgba(201, 192, 240, 0.10)',
  shadowColor: 'rgba(0, 0, 0, 0.85)',

  textPrimary: Palette.cloudWhite,
  textSecondary: Palette.darkTextSecondary,
  textMuted: Palette.darkTextMuted,
  textOnViolet: Palette.pureWhite,
  textOnVioletMuted: 'rgba(248, 246, 252, 0.88)',
  textOnBlush: Palette.cloudWhite,
  textOnBrightBlush: Palette.deepNavy,
  tintedLavenderText: Palette.cloudWhite,
  tintedLavenderMuted: Palette.darkTextSecondary,
  tintedBlushText: Palette.cloudWhite,
  tintedBlushMuted: Palette.darkTextSecondary,
  linkText: Palette.lavender,

  brandPrimary: Palette.violet,
  brandPrimaryRich: Palette.violetRich,
  brandPrimaryText: Palette.darkVioletText,
  brandLavender: Palette.lavender,
  brandPink: Palette.blushPink,
  brandPinkText: Palette.darkBlushText,
  statusSuccess: Palette.darkSuccessText,
  statusWarning: Palette.darkWarningText,
  statusDanger: Palette.darkBlushText,
  debit: Palette.darkDebitText,
  credit: Palette.darkCreditText,

  divider: 'rgba(201, 192, 240, 0.14)',
  borderSubtle: Palette.obsidianBorder,
  progressTrack: 'rgba(201, 192, 240, 0.22)',
  chipBg: Palette.obsidianElevated,
  chipText: Palette.cloudWhite,
  chipBorder: 'rgba(201, 192, 240, 0.24)',
  tabDockFill: 'rgba(11, 11, 15, 0.94)',
  tabDockFillOpaque: Palette.obsidianDock,
  tabPebbleFill: Palette.violet,
  tabInactiveColor: Palette.lavender,
  sidebarBg: Palette.obsidianDock,
  inputBg: Palette.obsidianElevated,
  backdrop: 'rgba(0, 0, 0, 0.80)',
  sheetBackdrop: 'rgba(0, 0, 0, 0.78)',
  mediaBackdrop: Palette.obsidianBlack,
  mediaControlBg: 'rgba(21, 21, 28, 0.88)',
  toastBg: Palette.obsidianElevated,
  toastText: Palette.cloudWhite,
  switchTrackFalse: Palette.obsidianBorder,
  switchTrackTrue: Palette.violet,

  gradientPrimary: [Palette.violet, Palette.violetRich],
  gradientSecondary: [Palette.obsidianElevated, Palette.obsidianLavender],
  gradientBlush: [Palette.blushPink, Palette.blushSoft],
  gradientDanger: [Palette.blushDeep, Palette.blushDangerDark],
  gradientSplash: [Palette.obsidianBlack, Palette.obsidianDock, Palette.obsidianLavender],
  skeletonShimmer: [Palette.obsidianCard, Palette.obsidianElevated, Palette.obsidianCard],
};

export const AVATAR_PALETTE_COLORS = [
  Palette.violet,
  Palette.violetRich,
  Palette.lavender,
  Palette.blushPink,
  Palette.violetDeep,
  Palette.deepNavy,
] as const;

export type TimeOfDay = 'morning' | 'midday' | 'evening';

export function getTimeOfDay(date = new Date()): TimeOfDay {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'midday';
  return 'evening';
}

/**
 * Atmospheric backdrops: pure black (#000000) in Dark Mode so every screen background,
 * safe area, ScrollView, header, and behind-keyboard area stays pure OLED black,
 * while Light Mode keeps serene Lavender Cloud tints.
 */
export function getAuroraPalette(
  role: UserRole | null,
  timeOfDay: TimeOfDay,
  isDark: boolean
): [string, string, string] {
  if (isDark) {
    return [Palette.obsidianBlack, Palette.obsidianBlack, Palette.obsidianBlack];
  }
  if (role === 'director') {
    return [Palette.cloudWhite, Palette.lavenderSoft, Palette.lavender];
  }
  if (role === 'teacher') {
    return [Palette.cloudWhite, Palette.lavenderSoft, Palette.cloudSoft];
  }
  if (timeOfDay === 'evening') return [Palette.cloudWhite, Palette.lavenderSoft, Palette.blushSoft];
  return [Palette.cloudWhite, Palette.cloudSoft, Palette.lavenderSoft];
}
