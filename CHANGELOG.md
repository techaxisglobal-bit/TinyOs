# Changelog — iOS Readiness & TestFlight Release Prep

## [Unreleased] — iOS Support (Expo SDK 58 / EAS Build)

### Added
- **EAS Build & Submit Config (`eas.json`):** Added `development`, `preview` (internal Ad-Hoc), and `production` (App Store / TestFlight with `autoIncrement`) profiles backed by EAS Environments.
- **Localized iOS Permissions (`locales/en.json`, `locales/es.json`):** Added clear, child-privacy-aware English and Spanish `Info.plist` permission descriptions for Camera, Photo Library (Read & Write), Face ID, and Notifications. Explicitly disabled unused microphone permissions in `expo-camera` and `expo-image-picker`.
- **Push Notifications (`src/lib/notifications.ts`):** Added foreground handler, contextual permission registration (`registerForPushNotificationsAsync`), `expo_push_token` persistence, notification tap routing in `_layout.tsx`, onboarding opt-in card, and an in-app **"Send Test Notification"** flow in Parent Family & Settings.
- **Stripe PaymentSheet & Apple Pay (`src/lib/stripePayment.ts`):** Wired `@stripe/stripe-react-native` `initPaymentSheet` and `presentPaymentSheet` with Apple Pay (`merchant.com.techaxis-global.tinyos`) in Parent Billing while preserving sandbox/demo fallback.
- **iOS Accessibility & Performance (`src/design-system/theme/useTinyTheme.ts`):** Added `AccessibilityInfo.isReduceTransparencyEnabled()` listener and a user **"Reduced Blur Glass"** toggle (`reducedBlur` in `appStore.ts` + Settings) so `GlassCard` and `PebbleTabBar` fall back cleanly from `<BlurView>` on older iPhones or when Reduce Transparency is enabled.
- **Maestro Cross-Platform & iOS Smoke Flows (`maestro/config.yaml`, `maestro/ios_smoke_flow.yaml`):** Parameterized `APP_ID` across all Maestro flows (`com.tinyos.app` for Android, `com.techaxis-global.tinyos` for iOS) and added `ios_smoke_flow.yaml`.
- **Unit Tests (`__tests__/iosReadiness.test.tsx`):** Added Jest coverage for `reducedBlur` fallback, push registration/test alert, and Stripe PaymentSheet fallback.
- **Documentation (`README.md`, `docs/IOS_FIRST_BUILD_AND_TESTFLIGHT.md`, `docs/APP_STORE_SUBMISSION_CHECKLIST.md`):** Added "Building for iOS from Windows", first-build credential walkthrough, TestFlight setup, App Privacy nutrition label, COPPA/age rating notes, screenshot sizes, and App Review template.

### Changed
- **iOS App Config (`app.json`):** Set `ios.bundleIdentifier` to `com.techaxis-global.tinyos`, `appleTeamId: "KNP6JF5S3Z"`, `buildNumber: "2"`, `supportsTablet: true`, `associatedDomains` placeholders, `ITSAppUsesNonExemptEncryption: false`, `CFBundleAllowMixedLocalizations: true`, and `expo-build-properties` with `ios.deploymentTarget: "16.4"` and `ios.useFrameworks: "dynamic"` (required by `@stripe/stripe-react-native` SPM integration). Kept `android.package` (`com.tinyos.app`) intact.
- **App Icon (`assets/images/icon.png`):** Updated to the `1024x1024` RGB TinyOs app icon PNG (without alpha) and removed the template `assets/expo.icon` override on iOS so Xcode generates `AppIcon.appiconset`.
- **Dependencies (`package.json`):** Installed missing peer dependency `react-native-svg`, added `expo-build-properties`, and aligned SDK 58 patch/minor versions via `npx expo install --fix` (`20/20` `expo-doctor` checks passing).
- **Sign in with Apple (`src/lib/auth/authService.ts`, `src/stores/authStore.ts`, `src/app/(auth)/invite.tsx`, `src/app/(auth)/sign-in.tsx`):** Added Apple Sign-In to Invite Redemption, preserved first-login `fullName` in Supabase metadata, handled cancellation gracefully, hydrated authenticated OAuth sessions, and adapted Apple button theme for Dark Mode.
- **Supabase SecureStore Adapter (`src/lib/supabase.ts`):** Added chunked read/write/delete under 1,800 bytes per key to prevent iOS Keychain 2,048-byte truncation on large sessions.
- **iOS UI Polish:** Updated `ScreenShell`, `PebbleTabBar`, `chat/[conversationId].tsx`, `teacher/log.tsx`, and modal forms (`today.tsx`, `family.tsx`, `billing.tsx`, `more.tsx`) for Dynamic Type (`minHeight`), Dynamic Island/home indicator spacing, interactive keyboard dismissal, `KeyboardAvoidingView` modals, and VoiceOver traits.
