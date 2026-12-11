import { Check } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FontFamilies, Radii, useTheme } from '@/design-system';
import { evaluatePasswordStrength } from '@/lib/auth/validation';

export function PasswordStrengthMeter({ password }: { password: string }) {
  const { colors } = useTheme();
  const result = evaluatePasswordStrength(password);

  if (!password) return null;

  const colorMap = {
    weak: colors.statusDanger,
    fair: colors.statusWarning,
    good: colors.brandPrimaryText,
    strong: colors.statusSuccess,
  };
  const labelMap = {
    weak: 'Needs a bit more strength',
    fair: 'Fair password',
    good: 'Good password',
    strong: 'Strong password',
  };

  const activeColor = colorMap[result.label];

  return (
    <View style={styles.container} accessibilityLiveRegion="polite">
      <View style={styles.barsRow}>
        {[1, 2, 3, 4].map((idx) => (
          <View
            key={idx}
            style={[
              styles.barSegment,
              {
                backgroundColor: idx <= result.score ? activeColor : colors.glassFill,
              },
            ]}
          />
        ))}
        <Text style={[styles.label, { color: activeColor }]}>{labelMap[result.label]}</Text>
      </View>

      <View style={styles.checksRow}>
        <CheckChip ok={result.checks.minLength} text="8+ chars" />
        <CheckChip ok={result.checks.upperLower} text="Aa" />
        <CheckChip ok={result.checks.number} text="123" />
        <CheckChip ok={result.checks.special} text="!@#" />
      </View>
    </View>
  );
}

function CheckChip({ ok, text }: { ok: boolean; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.chip}>
      <Check size={12} color={ok ? colors.statusSuccess : colors.textMuted} />
      <Text style={[styles.chipText, { color: ok ? colors.textPrimary : colors.textMuted }]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
    paddingHorizontal: 4,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  barSegment: {
    flex: 1,
    height: 5,
    borderRadius: Radii.pill,
  },
  label: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
    marginLeft: 6,
  },
  checksRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  chipText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
  },
});

