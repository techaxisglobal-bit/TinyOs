# TinyOs — Liquid Glass Childcare Management Platform

TinyOs is an all-in-one, multi-tenant Expo / React Native mobile application for daycares, preschools, and after-school programs, serving **Parents/Guardians**, **Teachers/Staff**, and **Directors/Admins** in a single role-adaptive app.

## Tech Stack
- **Mobile:** Expo SDK 58, React Native, TypeScript (strict mode), Expo Router
- **Liquid Glass UI:** `@shopify/react-native-skia` (Aurora mesh shader & Android frosted backdrop fallback), `expo-blur`, `react-native-reanimated` 4, `react-native-gesture-handler`, `expo-haptics`, `Bricolage Grotesque`
- **State & Offline Sync:** Zustand, TanStack Query + MMKV persister, MMKV offline mutation queue with idempotency keys & conflict resolution
- **Backend & Payments:** Supabase (Postgres + strict `organization_id` RLS, Auth with Email/Google/Apple, Private Storage signed URLs, Realtime), Deno Edge Functions (`parent-register`, `org-create`, `invite-lookup`, `invite-create`, `invite-redeem`, `invite-revoke`, `send-notification`, `stripe-payment-sheet`, `stripe-webhook`, `billing-cron`, `privacy-export-delete`)
- **Forms & Copy:** React Hook Form + Zod, English-only `i18next` (`en`)

---

## Setup & Environment Variables

Run all frontend commands inside the `frontend/` directory:

1. Install dependencies:
   ```bash
   cd frontend
   npm install
   ```

2. Copy `frontend/.env.example` to `frontend/.env` and fill in your credentials:
   ```bash
   cp .env.example .env
   ```

   **Client variables (`frontend/.env`):**
   - `EXPO_PUBLIC_SUPABASE_URL` — Your Supabase project URL
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` — Your Supabase publishable / anon key
   - `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` — Stripe Connect publishable test key (`pk_test_...`)
   - `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` — Google Cloud Web OAuth Client ID
   - `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` — Google Cloud iOS OAuth Client ID
   - `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` — Google Cloud iOS reversed client ID (`com.googleusercontent.apps.<PREFIX>`)
   - `EXPO_PUBLIC_PRIVACY_POLICY_URL` — Hosted Privacy Policy URL
   - `EXPO_PUBLIC_TERMS_URL` — Hosted Terms of Service URL

---

## Backend (Supabase)

Postgres migrations, RLS policies, seed data, and Deno Edge Functions live in [`../backend/`](../backend/README.md). Deploy database & functions from inside `backend/`:
```bash
cd ../backend
./scripts/deploy-supabase.sh ywmtzhcyhmrqpbvikmqt
```

---

## Running on iOS and Android

### Development Builds (Recommended for Skia, MMKV, Stripe, Biometrics & Push)
```bash
# Android (emulator or USB device)
npx expo run:android

# iOS (requires macOS + Xcode)
npx expo run:ios
```

### Start Metro Dev Server / Expo Go / Web
```bash
npx expo start
```

### Verification Commands
```bash
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint
npm test            # Jest + React Native Testing Library
npx expo install --check
npx expo-doctor
```

### Cross-Platform Maestro E2E Flows
Maestro flows live in `maestro/*.yaml` and parameterize `APP_ID`:
```bash
# Android APK / Dev Build (default: com.tinyos.app)
maestro test maestro/

# Physical iPhone running EAS Development Build
maestro test -e APP_ID=com.techaxis-global.tinyos maestro/
# Or run iOS smoke suite only:
maestro test -e APP_ID=com.techaxis-global.tinyos maestro/ios_smoke_flow.yaml
```

---

## Building for iOS from Windows

You do **not** need macOS, Xcode, or CocoaPods locally—all iOS builds and App Store Connect uploads run in the cloud via **EAS Build** (`eas-cli`).

1. **Install & Authenticate EAS CLI:**
   ```powershell
   npm install -g eas-cli
   eas login
   eas init
   ```
2. **Store Environment Variables in EAS (Never Commit Secrets):**
   ```powershell
   ./scripts/sync-eas-env.sh preview
   ```
   Or set them individually in PowerShell / Bash:
   ```powershell
   eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value "https://your-project-ref.supabase.co" --visibility plaintext
   eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "your-anon-key" --visibility sensitive
   eas env:create --environment preview --name EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY --value "pk_test_..." --visibility plaintext
   eas env:create --environment preview --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value "your-web-client-id.apps.googleusercontent.com" --visibility plaintext
   eas env:create --environment preview --name EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID --value "your-ios-client-id.apps.googleusercontent.com" --visibility plaintext
   eas env:create --environment preview --name EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME --value "com.googleusercontent.apps.your-ios-client-id" --visibility plaintext
   ```
3. **Register Your Physical iPhone UDID (for `development` and `preview` builds):**
   ```powershell
   eas device:create
   ```
   Scan the QR code on your iPhone and install the profile under **Settings -> General -> VPN & Device Management**.
4. **Build in the Cloud:**
   ```powershell
   # Development client (for Maestro & live Metro debugging on physical iPhone)
   eas build --platform ios --profile development

   # Internal Ad-Hoc preview build (installable directly via QR code on registered iPhones)
   eas build --platform ios --profile preview

   # Production App Store / TestFlight build
   eas build --platform ios --profile production
   ```
5. **Submit to TestFlight:**
   ```powershell
   eas submit --platform ios --profile production --latest
   ```

See the full walkthroughs and submission pack:
- [docs/IOS_FIRST_BUILD_AND_TESTFLIGHT.md](docs/IOS_FIRST_BUILD_AND_TESTFLIGHT.md) — Step-by-step Apple Developer credential prompts, APNs key setup, Apple Pay & Sign in with Apple portal steps, and TestFlight tester setup
- [docs/APP_STORE_SUBMISSION_CHECKLIST.md](docs/APP_STORE_SUBMISSION_CHECKLIST.md) — App Privacy nutrition label, COPPA/age rating, screenshot sizes, review notes template (including Guideline 3.1.3(e) childcare tuition exemption), and CI checklist
- [CHANGELOG.md](CHANGELOG.md) — Summary of iOS readiness updates
