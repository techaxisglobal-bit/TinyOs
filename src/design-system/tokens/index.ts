import { Platform } from 'react-native';

import {
  Accents,
  DarkColors,
  LightColors,
  Palette,
  getAuroraPalette,
  getTimeOfDay,
  type ThemeColors,
  type TimeOfDay,
} from '../colors';

export {
  Accents,
  DarkColors,
  LightColors,
  Palette,
  getAuroraPalette,
  getTimeOfDay,
  type ThemeColors,
  type TimeOfDay,
};

export type ThemeTokens = ThemeColors;
export const LightThemeTokens: ThemeTokens = LightColors;
export const DarkThemeTokens: ThemeTokens = DarkColors;

export const FontFamilies = {
  regular: 'Nunito_400Regular',
  medium: 'Nunito_500Medium',
  semibold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extrabold: 'Nunito_800ExtraBold',
} as const;

export const Typography = {
  display: { fontFamily: FontFamilies.bold, fontSize: 30, lineHeight: 38, letterSpacing: -0.4 },
  h1: { fontFamily: FontFamilies.bold, fontSize: 24, lineHeight: 32, letterSpacing: -0.2 },
  h2: { fontFamily: FontFamilies.bold, fontSize: 20, lineHeight: 28, letterSpacing: -0.1 },
  h3: { fontFamily: FontFamilies.semibold, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: FontFamilies.regular, fontSize: 15, lineHeight: 23 },
  bodyMedium: { fontFamily: FontFamilies.medium, fontSize: 15, lineHeight: 23 },
  caption: { fontFamily: FontFamilies.medium, fontSize: 13, lineHeight: 19 },
  overline: { fontFamily: FontFamilies.bold, fontSize: 11, lineHeight: 16, letterSpacing: 0.7 },
} as const;

export const Radii = {
  sm: 12,
  md: 16,
  card: 20,
  cardLarge: 24,
  lg: 24,
  input: 16,
  pill: 999,
} as const;

/** Airy 8px spacing grid */
export const Spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
} as const;

export const Shadows = {
  soft: {
    shadowColor: Palette.violetShadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 4,
  },
  elevated: {
    shadowColor: Palette.violetShadow,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.3,
    shadowRadius: 28,
    elevation: 8,
  },
} as const;

export const TabBarMetrics = {
  height: 68,
  horizontalMargin: 16,
  bottomMargin: Platform.OS === 'ios' ? 14 : 10,
  extraSpacing: 28,
} as const;
