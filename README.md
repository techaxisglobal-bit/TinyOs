# TinyOs — Liquid Glass Childcare Management Platform

TinyOs is an all-in-one, multi-tenant Expo / React Native mobile application for daycares, preschools, and after-school programs, serving **Parents/Guardians**, **Teachers/Staff**, and **Directors/Admins** in a single role-adaptive app.

## Tech Stack
- **Mobile:** Expo SDK 58, React Native, TypeScript (strict mode), Expo Router
- **Liquid Glass UI:** `@shopify/react-native-skia` (Aurora mesh shader & Android frosted backdrop fallback), `expo-blur`, `react-native-reanimated` 4, `react-native-gesture-handler`, `expo-haptics`, `Bricolage Grotesque`
- **State & Offline Sync:** Zustand, TanStack Query + MMKV persister, MMKV offline mutation queue with idempotency keys & conflict resolution
- **Backend & Payments:** Supabase (Postgres + strict `organization_id` RLS, Auth, Private Storage signed URLs, Realtime), Deno Edge Functions (`stripe-payment-sheet`, `stripe-webhook`, `billing-cron`, `send-notification`, `invite-redeem`, `privacy-export-delete`)
- **Forms & i18n:** React Hook Form + Zod, `i18next` (`en` / `es`)

---

## Setup & Environment Variables

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in your credentials:
   ```bash
   cp .env.example .env
   ```

   **Client variables (`.env`):**
   - `EXPO_PUBLIC_SUPABASE_URL` — Your Supabase project URL
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` — Your Supabase anon/public key
   - `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` — Stripe Connect publishable test key (`pk_test_...`)
   - `EXPO_PUBLIC_ENABLE_DEMO_FALLBACK` — Keep `true` to allow instant offline/demo role exploration

   **Edge Function secrets (set via Supabase CLI, never put in `.env`):**
   ```bash
   supabase secrets set \
     SUPABASE_SERVICE_ROLE_KEY=... \
     STRIPE_SECRET_KEY=sk_test_... \
     STRIPE_WEBHOOK_SECRET=whsec_... \
     RESEND_API_KEY=re_... \
     TWILIO_ACCOUNT_SID=... \
     TWILIO_AUTH_TOKEN=... \
     TWILIO_FROM_NUMBER=+1...
   ```

---

## Supabase Database, RLS & Seed Data

Apply ordered migrations and realistic demo seed (1 center, 3 rooms, 12 children, staff, invoices, ledger, messages):
```bash
supabase db reset
# or push to hosted project:
supabase db push
```
Deploy Edge Functions:
```bash
supabase functions deploy stripe-payment-sheet stripe-webhook billing-cron send-notification invite-redeem privacy-export-delete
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
   eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value "https://your-project-ref.supabase.co" --visibility plaintext
   eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "your-anon-key" --visibility sensitive
   eas env:create --environment preview --name EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY --value "pk_test_..." --visibility plaintext
   eas env:create --environment preview --name EXPO_PUBLIC_ENABLE_DEMO_FALLBACK --value "true" --visibility plaintext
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
