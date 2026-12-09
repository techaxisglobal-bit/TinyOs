import { ArrowRight, Baby, Building2, Users } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Accents, FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import type { Membership } from '@/lib/types/domain';
import { useAuthStore } from '@/stores/authStore';

export default function RolePickerScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const memberships = useAuthStore((s) => s.memberships);
  const selectMembership = useAuthStore((s) => s.selectMembership);

  const pick = (m: Membership) => {
    haptics.success();
    selectMembership(m.id);
    navigatePostAuth(m.role);
  };

  return (
    <AuthScaffold
      title={t('authFlow.rolePickerTitle')}
      subtitle={t('authFlow.rolePickerSub')}
      showBack={false}
    >
      <View style={styles.list}>
        {memberships.map((m) => {
          const isTeacher = m.role === 'teacher';
          const isDirector = m.role === 'director';
          const bg = isDirector
            ? Accents.violetSoft
            : isTeacher
              ? Accents.aquaSoft
              : Accents.coralSoft;
          const color = isDirector
            ? Accents.violet
            : isTeacher
              ? Accents.aqua
              : Accents.coral;
          const Icon = isDirector ? Building2 : isTeacher ? Users : Baby;

          return (
            <GlassCard
              key={m.id}
              elevated
              testID={`role-picker-${m.role}`}
              onPress={() => pick(m)}
              accessibilityLabel={`Open as ${t(`roles.${m.role}`)} at ${m.organizationName}`}
            >
              <View style={styles.row}>
                <View style={[styles.iconBox, { backgroundColor: bg }]}>
                  <Icon size={22} color={color} />
                </View>
                <View style={styles.info}>
                  <Text style={[styles.roleName, { color: tokens.textPrimary }]}>
                    {t(`roles.${m.role}`)}
                  </Text>
                  <Text style={[styles.orgName, { color: tokens.textSecondary }]}>
                    {m.organizationName}
                  </Text>
                </View>
                <ArrowRight size={18} color={tokens.textMuted} />
              </View>
            </GlassCard>
          );
        })}
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, gap: 2 },
  roleName: { fontFamily: FontFamilies.bold, fontSize: 17 },
  orgName: { fontFamily: FontFamilies.regular, fontSize: 13 },
});

