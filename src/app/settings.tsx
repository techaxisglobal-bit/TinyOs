import { router } from 'expo-router';
import { Globe, KeyRound, LogOut, Moon, RefreshCw, Shield, ShieldCheck, X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Accents, FontFamilies, GlassButton, GlassCard, Radii, useTinyTheme } from '@/design-system';
import { authService } from '@/lib/auth/authService';
import { haptics } from '@/lib/haptics';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import i18n from '@/lib/i18n';
import type { OfflineMutation } from '@/lib/offlineQueue';
import { getVerticalBounceProps, VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';
import type { UserRole } from '@/lib/types/domain';
import { useAppStore, type ThemePreference } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

export default function SettingsModal() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const { refreshing, onRefresh } = usePullToRefresh();

  const currentUser = useAppStore((s) => s.currentUser);
  const themePreference = useAppStore((s) => s.themePreference);
  const setThemePreference = useAppStore((s) => s.setThemePreference);
  const setLocale = useAppStore((s) => s.setLocale);
  const toggleBiometrics = useAppStore((s) => s.toggleBiometrics);
  const switchRoleDemo = useAppStore((s) => s.switchRoleDemo);
  const offlineQueue = useAppStore((s) => s.offlineQueue);
  const syncOfflineQueue = useAppStore((s) => s.syncOfflineQueue);
  const resolveSyncConflict = useAppStore((s) => s.resolveSyncConflict);
  const signOut = useAuthStore((s) => s.signOut);
  const autoLockMinutes = useAuthStore((s) => s.autoLockMinutes);
  const setAutoLockMinutes = useAuthStore((s) => s.setAutoLockMinutes);
  const memberships = useAuthStore((s) => s.memberships);
  const selectMembership = useAuthStore((s) => s.selectMembership);

  const currentLang = i18n.language === 'es' ? 'es' : 'en';

  const handleRoleSwitch = (role: UserRole) => {
    haptics.selection();
    switchRoleDemo(role);
    router.replace('/');
  };

  return (
    <FlatList<OfflineMutation>
      {...VERTICAL_SCROLL_PROPS}
      {...getVerticalBounceProps(true)}
      data={offlineQueue}
      keyExtractor={(m) => m.id}
      style={styles.flex}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={Accents.coral}
          colors={[Accents.coral, Accents.aqua]}
        />
      }
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 36 },
      ]}
      ListHeaderComponent={
        <View style={styles.stackGap}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>Settings</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close settings"
              onPress={() => router.back()}
              style={styles.closeBtn}
            >
              <X size={22} color={tokens.textPrimary} />
            </Pressable>
          </View>

          <GlassCard style={styles.card}>
            <View style={styles.row}>
              <RefreshCw size={18} color={Accents.coral} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {t('roles.switchRole')}
              </Text>
            </View>
            <View style={styles.pillRow}>
              {(['parent', 'teacher', 'director'] as const).map((r) => {
                const active = currentUser?.role === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => handleRoleSwitch(r)}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active ? Accents.coral : tokens.glassFill,
                        borderColor: active ? Accents.coral : tokens.specularStart,
                      },
                    ]}
                  >
                    <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                      {t(`roles.${r}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassCard>

          <GlassCard style={styles.card}>
            <View style={styles.row}>
              <Moon size={18} color={Accents.violet} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Appearance</Text>
            </View>
            <View style={styles.pillRow}>
              {(['system', 'light', 'dark'] as ThemePreference[]).map((pref) => {
                const active = themePreference === pref;
                return (
                  <Pressable
                    key={pref}
                    onPress={() => {
                      haptics.selection();
                      setThemePreference(pref);
                    }}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active ? Accents.violet : tokens.glassFill,
                        borderColor: active ? Accents.violet : tokens.specularStart,
                      },
                    ]}
                  >
                    <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                      {t(`common.${pref}Mode`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassCard>

          <GlassCard style={styles.card}>
            <View style={styles.row}>
              <Globe size={18} color={Accents.aqua} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Language / Idioma</Text>
            </View>
            <View style={styles.pillRow}>
              {(['en', 'es'] as const).map((lang) => {
                const active = currentLang === lang;
                return (
                  <Pressable
                    key={lang}
                    onPress={() => {
                      haptics.selection();
                      setLocale(lang);
                    }}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active ? Accents.aqua : tokens.glassFill,
                        borderColor: active ? Accents.aqua : tokens.specularStart,
                      },
                    ]}
                  >
                    <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                      {lang === 'en' ? t('common.english') : t('common.spanish')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassCard>

          <GlassCard style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.row}>
                <Shield size={18} color={Accents.mint} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Biometric Unlock</Text>
              </View>
              <Switch
                value={currentUser?.biometricEnabled ?? false}
                onValueChange={toggleBiometrics}
              />
            </View>
            {currentUser?.biometricEnabled ? (
              <View style={styles.pillRow}>
                {[
                  { label: '1 min', minutes: 1 },
                  { label: '5 min', minutes: 5 },
                  { label: '15 min', minutes: 15 },
                  { label: 'Off', minutes: 0 },
                ].map((opt) => {
                  const active = autoLockMinutes === opt.minutes;
                  return (
                    <Pressable
                      key={opt.minutes}
                      onPress={() => {
                        haptics.selection();
                        setAutoLockMinutes(opt.minutes);
                      }}
                      style={[
                        styles.pill,
                        {
                          backgroundColor: active ? Accents.mint : tokens.glassFill,
                          borderColor: active ? Accents.mint : tokens.specularStart,
                        },
                      ]}
                    >
                      <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </GlassCard>

          {currentUser?.role === 'parent' ? (
            <GlassCard style={styles.card}>
              <View style={styles.row}>
                <KeyRound size={18} color={Accents.coral} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t('authFlow.kioskPinTitle')}
                </Text>
              </View>
              <GlassButton
                label="Manage Tablet Check-In PIN"
                variant="glass"
                onPress={() => router.push('/(auth)/kiosk-pin')}
              />
            </GlassCard>
          ) : null}

          {currentUser?.role === 'director' ? (
            <GlassCard style={styles.card}>
              <View style={styles.row}>
                <ShieldCheck size={18} color={Accents.violet} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Admin Two-Step MFA (TOTP)
                </Text>
              </View>
              <GlassButton
                label="Configure Authenticator App"
                variant="glass"
                onPress={async () => {
                  const res = await authService.enrollTotp().catch(() => null);
                  if (res) {
                    Alert.alert('TOTP Secret Ready', `Add secret key ${res.secret} in your authenticator app.`);
                  }
                }}
              />
            </GlassCard>
          ) : null}

          {memberships.length > 1 ? (
            <GlassCard style={styles.card}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Account Memberships</Text>
              <View style={styles.pillRow}>
                {memberships.map((m) => (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      selectMembership(m.id);
                      router.replace('/');
                    }}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: currentUser?.role === m.role ? Accents.aqua : tokens.glassFill,
                        borderColor: currentUser?.role === m.role ? Accents.aqua : tokens.specularStart,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        { color: currentUser?.role === m.role ? '#FFF' : tokens.textPrimary },
                      ]}
                    >
                      {t(`roles.${m.role}`)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </GlassCard>
          ) : null}

          <Text style={[styles.queueTitle, { color: tokens.textPrimary }]}>
            Offline Sync Queue ({offlineQueue.length})
          </Text>
        </View>
      }
      renderItem={({ item: m }) => (
        <GlassCard style={styles.conflictBox}>
          <Text style={[styles.sub, { color: tokens.textPrimary }]}>
            {m.kind} · {m.status}
          </Text>
          {m.status === 'conflict' ? (
            <View style={styles.pillRow}>
              <GlassButton
                label="Keep Mine"
                variant="aqua"
                onPress={() => resolveSyncConflict(m.id, 'keep_local')}
              />
              <GlassButton
                label="Discard"
                variant="glass"
                onPress={() => resolveSyncConflict(m.id, 'discard_local')}
              />
            </View>
          ) : null}
        </GlassCard>
      )}
      ListFooterComponent={
        <View style={styles.stackGap}>
          <GlassButton label="Sync Now" variant="glass" onPress={() => syncOfflineQueue()} />
          <GlassButton
            testID="settings-signout-btn"
            label="Sign Out"
            variant="danger"
            icon={<LogOut size={16} color="#FFF" />}
            onPress={async () => {
              await signOut('user');
              if (router.canDismiss()) {
                router.dismissAll();
              }
              router.replace('/(auth)/signed-out');
            }}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { paddingHorizontal: 20, gap: 14 },
  stackGap: { gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FontFamilies.extrabold, fontSize: 28 },
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontFamily: FontFamilies.bold, fontSize: 15 },
  queueTitle: { fontFamily: FontFamilies.bold, fontSize: 16, paddingHorizontal: 4, marginTop: 2 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillText: { fontFamily: FontFamilies.bold, fontSize: 13 },
  sub: { fontFamily: FontFamilies.medium, fontSize: 13 },
  conflictBox: { gap: 8 },
});
