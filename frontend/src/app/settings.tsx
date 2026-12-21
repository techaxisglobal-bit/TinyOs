import { router, type Href } from 'expo-router';
import {
  BellRing,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { FormInput, type FormInputHandle } from '@/components/FormInput';
import { LegalLinksRow } from '@/components/auth/LegalLinksRow';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { KeyboardModal } from '@/components/KeyboardModal';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import {
  CloudAvatar,
  CloudBadge,
  CloudChip,
  FontFamilies,
  GlassButton,
  GlassCard,
  useTheme,
} from '@/design-system';
import { authService } from '@/lib/auth/authService';
import { routeForRole, safeBack } from '@/lib/auth/navigation';
import { changePasswordSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import {
  getCachedExpoPushToken,
  getNotificationPermissionStatus,
  registerForPushNotificationsAsync,
  sendTestNotificationAsync,
} from '@/lib/notifications';
import { useAppStore, type ThemePreference } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';

export default function SettingsModal() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const themePreference = useAppStore((s) => s.themePreference);
  const setThemePreference = useAppStore((s) => s.setThemePreference);
  const reducedBlur = useAppStore((s) => s.reducedBlur);
  const setReducedBlur = useAppStore((s) => s.setReducedBlur);
  const toggleBiometrics = useAppStore((s) => s.toggleBiometrics);
  const updateNotificationPrefs = useAppStore((s) => s.updateNotificationPrefs);
  const offlineQueue = useAppStore((s) => s.offlineQueue);
  const syncOfflineQueue = useAppStore((s) => s.syncOfflineQueue);
  const resolveSyncConflict = useAppStore((s) => s.resolveSyncConflict);
  const parentalPin = useAppStore((s) => s.parentalPin);
  const signOut = useAuthStore((s) => s.signOut);
  const changePassword = useAuthStore((s) => s.changePassword);
  const deleteAccount = useAuthStore((s) => s.deleteAccount);
  const storeLinkedProviders = useAuthStore((s) => s.linkedProviders);
  const autoLockMinutes = useAuthStore((s) => s.autoLockMinutes);
  const setAutoLockMinutes = useAuthStore((s) => s.setAutoLockMinutes);
  const memberships = useAuthStore((s) => s.memberships);
  const selectMembership = useAuthStore((s) => s.selectMembership);

  const linkedProviders =
    storeLinkedProviders.length > 0
      ? storeLinkedProviders
      : (currentUser?.authProviders ?? (currentUser?.authProvider ? [currentUser.authProvider] : ['email']));
  const hasEmailAuth = linkedProviders.includes('email');

  const [gateOpen, setGateOpen] = useState(false);
  const [gateInput, setGateInput] = useState('');
  const [gateUnlocked, setGateUnlocked] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [pushPermission, setPushPermission] = useState<'granted' | 'denied' | 'undetermined' | 'unavailable'>('undetermined');
  const gateRef = useRef<FormInputHandle>(null);

  useEffect(() => {
    let mounted = true;
    getNotificationPermissionStatus()
      .then((status) => {
        if (mounted) setPushPermission(status);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const notifPrefs = currentUser?.notificationPreferences;

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);
  const currentPwdRef = useRef<FormInputHandle>(null);
  const newPwdRef = useRef<FormInputHandle>(null);
  const confirmNewPwdRef = useRef<FormInputHandle>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePwd, setDeletePwd] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteConfirmRef = useRef<FormInputHandle>(null);
  const deletePwdRef = useRef<FormInputHandle>(null);

  const handleChangePassword = async () => {
    const parsed = changePasswordSchema.safeParse({
      currentPassword: currentPwd,
      newPassword: newPwd,
      confirmNewPassword: confirmNewPwd,
    });
    if (!parsed.success) {
      haptics.error();
      setPwdError(parsed.error.issues[0]?.message ?? 'Check your password fields.');
      return;
    }
    setPwdError(null);
    setPwdSaving(true);
    try {
      const res = await changePassword(currentPwd, newPwd);
      if (!res.ok) {
        haptics.error();
        setPwdError(res.error ?? 'Could not update password.');
        return;
      }
      haptics.success();
      setPasswordModalOpen(false);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      useToastStore.getState().show({ title: 'Password updated', tone: 'violet' });
    } finally {
      setPwdSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      haptics.error();
      setDeleteError('Type DELETE to confirm permanent account removal.');
      return;
    }
    if (hasEmailAuth && !deletePwd.trim()) {
      haptics.error();
      setDeleteError('Enter your current password to confirm account deletion.');
      return;
    }
    setDeleteError(null);
    setDeleting(true);
    try {
      const res = await deleteAccount(hasEmailAuth ? deletePwd : undefined);
      if (!res.ok) {
        haptics.error();
        setDeleteError(res.error ?? 'Could not delete account right now.');
        return;
      }
      haptics.success();
      setDeleteModalOpen(false);
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace('/(auth)/welcome');
    } finally {
      setDeleting(false);
    }
  };

  const verifyParentalGate = () => {
    const clean = gateInput.trim();
    if (clean === '9' || clean === parentalPin) {
      haptics.success();
      setGateUnlocked(true);
      setGateOpen(false);
      setGateInput('');
      setGateError(null);
      useToastStore.getState().show({ title: 'Privacy controls unlocked', tone: 'violet' });
    } else {
      haptics.error();
      setGateError('Answer 4 + 5 (= 9) or enter center PIN.');
    }
  };

  return (
    <KeyboardScreen
      modalSheet
      applyTopSafeArea={false}
      maxWidth={720}
      extraBottomPadding={28}
      innerStyle={styles.innerColumn}
    >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Profile & Settings</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close settings"
            onPress={() => safeBack()}
            style={[styles.closeBtn, { backgroundColor: colors.chipBg }]}
          >
            <X size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        {currentUser ? (
          <GlassCard elevated>
            <View style={styles.profileRow}>
              <CloudAvatar
                name={currentUser.fullName}
                size={54}
                backgroundColor={colors.brandPrimary}
                ringColor={colors.brandLavender}
                showOnlineDot
              />
              <View style={styles.profileInfo}>
                <View style={styles.profileTop}>
                  <Text style={[styles.profileName, { color: colors.textPrimary }]}>
                    {currentUser.fullName}
                  </Text>
                  <CloudBadge label={t(`roles.${currentUser.role}`)} tone="blush" />
                </View>
                <Text style={[styles.sub, { color: colors.textSecondary }]}>
                  {currentUser.email}
                </Text>
                <View style={styles.providerRow}>
                  {linkedProviders.map((provider) => (
                    <CloudBadge
                      key={provider}
                      label={
                        provider === 'google'
                          ? 'Google Sign-In'
                          : provider === 'apple'
                            ? 'Apple ID'
                            : 'Email & Password'
                      }
                      tone="lavender"
                    />
                  ))}
                </View>
              </View>
            </View>
          </GlassCard>
        ) : null}

        {/* Theme */}
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <Moon size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Appearance</Text>
          </View>
          <View style={styles.pillRow}>
            {(['light', 'dark', 'system'] as ThemePreference[]).map((pref) => (
              <CloudChip
                key={pref}
                label={t(`common.${pref}Mode`)}
                selected={themePreference === pref}
                onPress={() => setThemePreference(pref)}
              />
            ))}
          </View>
          <View style={styles.rowBetween}>
            <View style={[styles.row, { flex: 1 }]}>
              <Sparkles size={16} color={colors.brandPrimaryText} />
              <Text style={[styles.sub, { color: colors.textPrimary, flex: 1 }]}>
                Reduced Blur Surface (Battery & Legacy Devices)
              </Text>
            </View>
            <Switch
              accessibilityLabel="Reduced Blur Surface"
              value={reducedBlur}
              trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
              thumbColor={colors.textOnViolet}
              onValueChange={(v) => {
                haptics.selection();
                setReducedBlur(v);
              }}
            />
          </View>
        </GlassCard>

        {/* Push Notifications & Center */}
        <GlassCard style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.row}>
              <BellRing size={18} color={colors.brandPrimaryText} />
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Notifications</Text>
            </View>
            <CloudBadge
              label={
                pushPermission === 'granted'
                  ? 'Enabled'
                  : pushPermission === 'denied'
                    ? 'Blocked'
                    : 'Not Set'
              }
              tone={pushPermission === 'granted' ? 'lavender' : 'blush'}
            />
          </View>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>
            {pushPermission === 'granted'
              ? getCachedExpoPushToken()
                ? 'Push token registered for announcements, meetings, Saplings updates, and child reports.'
                : 'Local alerts enabled. Remote APNs/FCM tokens register on physical devices.'
              : pushPermission === 'denied'
                ? 'Notifications are blocked in device Settings. Open Settings to enable alerts.'
                : 'Enable alerts for announcements, meetings, child check-ins, daily reports, and urgent notices.'}
          </Text>
          <View style={styles.pillRow}>
            <GlassButton
              label={pushPermission === 'denied' ? 'Open Device Settings' : 'Enable Alerts'}
              variant="primary"
              onPress={async () => {
                if (pushPermission === 'denied') {
                  await Linking.openSettings().catch(() => {});
                  return;
                }
                const res = await registerForPushNotificationsAsync(
                  currentUser?.id,
                  currentUser?.organizationId
                );
                setPushPermission(res.status);
                if (res.status === 'granted') haptics.success();
                else haptics.warning();
                Alert.alert(
                  res.status === 'granted' ? 'Alerts Ready' : 'Permission Needed',
                  res.token
                    ? 'Push notifications are enabled and registered for this device.'
                    : res.reason ?? 'Notifications updated.'
                );
              }}
            />
            <GlassButton
              label="Open Inbox"
              variant="secondary"
              onPress={() => router.push('/notifications' as Href)}
            />
            <GlassButton
              label="Send Test Notification"
              variant="ghost"
              onPress={async () => {
                const res = await sendTestNotificationAsync({
                  userId: currentUser?.id,
                  organizationId: currentUser?.organizationId,
                  role: currentUser?.role,
                });
                if (res.ok) {
                  setPushPermission('granted');
                  haptics.success();
                } else {
                  haptics.warning();
                }
                Alert.alert(res.ok ? 'Test Alert Scheduled' : 'Notifications Disabled', res.message);
              }}
            />
          </View>
          {notifPrefs ? (
            <View style={{ gap: 10, marginTop: 8 }}>
              {(
                [
                  { key: 'announcements', label: 'Center & Classroom Announcements' },
                  { key: 'meetings', label: 'Meetings & Calendar Events' },
                  { key: 'reports', label: 'Daily Reports, Observations & Photos' },
                  { key: 'attendance', label: 'Check-In, Check-Out & Absences' },
                  { key: 'messages', label: 'Teacher & Parent Messages' },
                  { key: 'incidents', label: 'Incidents & Emergency Alerts' },
                  { key: 'billing', label: 'Tuition Invoices & Payments' },
                ] as const
              ).map((item) => (
                <View key={item.key} style={styles.rowBetween}>
                  <Text style={[styles.sub, { color: colors.textPrimary, flex: 1 }]}>
                    {item.label}
                  </Text>
                  <Switch
                    accessibilityLabel={item.label}
                    value={notifPrefs[item.key] !== false}
                    trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
                    thumbColor={colors.textOnViolet}
                    onValueChange={(v) => {
                      haptics.selection();
                      updateNotificationPrefs({ [item.key]: v });
                    }}
                  />
                </View>
              ))}
            </View>
          ) : null}
        </GlassCard>

        {/* Parental Gate & Privacy Controls */}
        <GlassCard style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.row}>
              {gateUnlocked ? (
                <Unlock size={18} color={colors.brandPrimaryText} />
              ) : (
                <Lock size={18} color={colors.brandPinkText} />
              )}
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                Child Privacy & Security Gate
              </Text>
            </View>
            <CloudBadge label={gateUnlocked ? 'Unlocked' : 'Protected'} tone={gateUnlocked ? 'lavender' : 'blush'} />
          </View>

          {!gateUnlocked ? (
            <>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                Sensitive privacy controls (biometric lock, kiosk PIN, and COPPA data export) require grown-up verification.
              </Text>
              <GlassButton
                label="Unlock Privacy Controls"
                variant="secondary"
                onPress={() => setGateOpen(true)}
              />
            </>
          ) : (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.row}>
                  <Shield size={18} color={colors.brandPrimaryText} />
                  <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Biometric Unlock</Text>
                </View>
                <Switch
                  value={currentUser?.biometricEnabled ?? false}
                  trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
                  thumbColor={colors.textOnViolet}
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
                  ].map((opt) => (
                    <CloudChip
                      key={opt.minutes}
                      label={opt.label}
                      selected={autoLockMinutes === opt.minutes}
                      onPress={() => setAutoLockMinutes(opt.minutes)}
                    />
                  ))}
                </View>
              ) : null}

              {currentUser?.role === 'parent' ? (
                <GlassButton
                  label="Manage Tablet Check-In PIN"
                  variant="ghost"
                  icon={<KeyRound size={16} color={colors.linkText} />}
                  onPress={() => router.push('/(auth)/kiosk-pin')}
                />
              ) : null}

              {currentUser?.role === 'director' ? (
                <GlassButton
                  label="Configure Authenticator App (TOTP)"
                  variant="ghost"
                  icon={<ShieldCheck size={16} color={colors.linkText} />}
                  onPress={async () => {
                    const res = await authService.enrollTotp().catch(() => null);
                    if (res) {
                      Alert.alert('TOTP Secret Ready', `Add secret key ${res.secret} in your authenticator app.`);
                    }
                  }}
                />
              ) : null}
            </View>
          )}
        </GlassCard>

        {memberships.length > 1 ? (
          <GlassCard style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Account Memberships</Text>
            <View style={styles.pillRow}>
              {memberships.map((m) => (
                <CloudChip
                  key={m.id}
                  label={t(`roles.${m.role}`)}
                  selected={currentUser?.role === m.role}
                  onPress={() => {
                    selectMembership(m.id);
                    if (router.canDismiss()) {
                      router.dismissAll();
                    }
                    router.replace(routeForRole(m.role));
                  }}
                />
              ))}
            </View>
          </GlassCard>
        ) : null}

        {/* Offline Queue Inspector (Staff / Admin or Dev Mode) */}
        {currentUser?.role === 'teacher' || currentUser?.role === 'director' || __DEV__ ? (
          <GlassCard style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              Offline Sync Queue ({offlineQueue.length})
            </Text>
            {offlineQueue.map((m) => (
              <View key={m.id} style={styles.conflictBox}>
                <Text style={[styles.sub, { color: colors.textPrimary }]}>
                  {m.kind} · {m.status}
                </Text>
                {m.status === 'conflict' ? (
                  <View style={styles.pillRow}>
                    <GlassButton
                      label="Keep Mine"
                      variant="primary"
                      onPress={() => resolveSyncConflict(m.id, 'keep_local')}
                    />
                    <GlassButton
                      label="Discard"
                      variant="ghost"
                      onPress={() => resolveSyncConflict(m.id, 'discard_local')}
                    />
                  </View>
                ) : null}
              </View>
            ))}
            <GlassButton label="Sync Now" variant="secondary" onPress={() => syncOfflineQueue()} />
          </GlassCard>
        ) : null}

        {/* Account Security & Legal */}
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <KeyRound size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Account & Legal</Text>
          </View>
          {hasEmailAuth ? (
            <GlassButton
              testID="settings-change-password-btn"
              label={t('authFlow.changePasswordTitle')}
              variant="secondary"
              onPress={() => {
                setPwdError(null);
                setPasswordModalOpen(true);
              }}
            />
          ) : (
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              Managed via {linkedProviders.map((p) => (p === 'apple' ? 'Apple' : 'Google')).join(' & ')}.
            </Text>
          )}
          <LegalLinksRow />
        </GlassCard>

        <GlassButton
          testID="settings-signout-btn"
          label="Sign Out"
          variant="danger"
          icon={<LogOut size={16} color={colors.textOnViolet} />}
          onPress={async () => {
            await signOut('user');
            if (router.canDismiss()) {
              router.dismissAll();
            }
            router.replace('/(auth)/signed-out');
          }}
        />

        <GlassButton
          testID="settings-delete-account-btn"
          label={t('authFlow.deleteAccountTitle')}
          variant="ghost"
          icon={<Trash2 size={16} color={colors.statusDanger} />}
          onPress={() => {
            setDeleteConfirmText('');
            setDeletePwd('');
            setDeleteError(null);
            setDeleteModalOpen(true);
          }}
        />

      <KeyboardModal
        visible={passwordModalOpen}
        onClose={() => {
          setPwdError(null);
          setPasswordModalOpen(false);
        }}
      >
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Change Password</Text>
        <FormInput
          ref={currentPwdRef}
          preset="currentPassword"
          name="settings-current-password"
          testID="settings-current-password-input"
          label="Current Password"
          value={currentPwd}
          onChangeText={(next) => {
            setCurrentPwd(next);
            setPwdError(null);
          }}
          nextFieldRef={newPwdRef}
          placeholder="Enter current password"
        />
        <FormInput
          ref={newPwdRef}
          preset="newPassword"
          name="settings-new-password"
          testID="settings-new-password-input"
          label="New Password"
          value={newPwd}
          onChangeText={(next) => {
            setNewPwd(next);
            setPwdError(null);
          }}
          nextFieldRef={confirmNewPwdRef}
          placeholder="8+ characters with a letter and number"
        />
        <PasswordStrengthMeter password={newPwd} />
        <FormInput
          ref={confirmNewPwdRef}
          preset="confirmPassword"
          name="settings-confirm-password"
          testID="settings-confirm-password-input"
          label="Confirm New Password"
          value={confirmNewPwd}
          onChangeText={(next) => {
            setConfirmNewPwd(next);
            setPwdError(null);
          }}
          returnKeyType="done"
          onSubmitEditing={handleChangePassword}
          placeholder="Re-enter new password"
          error={pwdError ?? undefined}
        />
        <View style={styles.pillRow}>
          <GlassButton
            label="Cancel"
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() => setPasswordModalOpen(false)}
          />
          <GlassButton
            testID="settings-save-password-btn"
            label="Update"
            variant="primary"
            loading={pwdSaving}
            style={{ flex: 1 }}
            onPress={handleChangePassword}
          />
        </View>
      </KeyboardModal>

      <KeyboardModal
        visible={deleteModalOpen}
        onClose={() => {
          setDeleteError(null);
          setDeleteModalOpen(false);
        }}
      >
        <Text style={[styles.cardTitle, { color: colors.statusDanger }]}>
          Delete TinyOs Account
        </Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          This permanently deletes your login, personal profile, and guardian access
          {linkedProviders.includes('apple') ? ' and revokes your Sign in with Apple token' : ''}.
        </Text>
        <FormInput
          ref={deleteConfirmRef}
          preset="text"
          name="delete-confirm-phrase"
          testID="settings-delete-confirm-input"
          label='Type "DELETE" to confirm'
          value={deleteConfirmText}
          onChangeText={(v) => {
            setDeleteConfirmText(v);
            setDeleteError(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          nextFieldRef={hasEmailAuth ? deletePwdRef : undefined}
          returnKeyType={hasEmailAuth ? 'next' : 'done'}
          blurOnSubmit={!hasEmailAuth}
          onSubmitEditing={() => {
            if (!hasEmailAuth) {
              void handleDeleteAccount();
            }
          }}
          placeholder="DELETE"
          error={!hasEmailAuth ? (deleteError ?? undefined) : undefined}
        />
        {hasEmailAuth ? (
          <FormInput
            ref={deletePwdRef}
            preset="currentPassword"
            name="delete-reauth-password"
            testID="settings-delete-password-input"
            label="Current Password"
            value={deletePwd}
            onChangeText={(v) => {
              setDeletePwd(v);
              setDeleteError(null);
            }}
            returnKeyType="done"
            onSubmitEditing={handleDeleteAccount}
            placeholder="Re-enter your password"
            error={deleteError ?? undefined}
          />
        ) : null}
        <View style={styles.pillRow}>
          <GlassButton
            label="Cancel"
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() => setDeleteModalOpen(false)}
          />
          <GlassButton
            testID="settings-confirm-delete-btn"
            label="Delete Forever"
            variant="danger"
            loading={deleting}
            style={{ flex: 1 }}
            onPress={handleDeleteAccount}
          />
        </View>
      </KeyboardModal>

      <KeyboardModal
        visible={gateOpen}
        onClose={() => {
          setGateError(null);
          setGateOpen(false);
        }}
      >
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Grown-Up Check</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          For child safety, solve 4 + 5 or enter your 4-digit gate PIN (2026) to manage privacy controls.
        </Text>
        <FormInput
          ref={gateRef}
          preset="numeric"
          name="parental-gate-pin"
          label="Answer or PIN"
          value={gateInput}
          onChangeText={(v) => {
            setGateInput(v);
            setGateError(null);
          }}
          placeholder="Enter 9 or 2026"
          error={gateError ?? undefined}
          returnKeyType="done"
          onSubmitEditing={verifyParentalGate}
        />
        <View style={styles.pillRow}>
          <GlassButton label="Cancel" variant="ghost" style={{ flex: 1 }} onPress={() => setGateOpen(false)} />
          <GlassButton label="Verify" variant="primary" style={{ flex: 1 }} onPress={verifyParentalGate} />
        </View>
      </KeyboardModal>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  innerColumn: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 16 },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, flexShrink: 1, fontFamily: FontFamilies.bold, fontSize: 26 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  profileInfo: { flex: 1, gap: 4 },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  providerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  profileName: { fontFamily: FontFamilies.bold, fontSize: 18 },
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontFamily: FontFamilies.bold, fontSize: 15 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sub: { fontFamily: FontFamilies.medium, fontSize: 13, lineHeight: 19 },
  conflictBox: { gap: 8, paddingVertical: 6 },
});
