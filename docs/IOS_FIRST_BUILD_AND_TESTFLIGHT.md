# TinyOs — First iOS Build & TestFlight Walkthrough (from Windows)

No Mac, Xcode, or iOS Simulator is required. All native iOS compilation, signing, and App Store Connect uploads run on **EAS Build** and **EAS Submit**.

---

## Prerequisites (One-Time Setup)

1. **Expo Account:** Create or sign in at <https://expo.dev>.
2. **Apple Developer Program Membership (\$99/year):** Enroll at <https://developer.apple.com/programs/> using your Apple ID (enable Two-Factor Authentication).
3. **Install EAS CLI on Windows (PowerShell or Git Bash):**
   ```powershell
   npm install -g eas-cli
   eas login
   ```
4. **Initialize EAS Project ID (one-time):**
   ```powershell
   eas init
   ```
   When prompted to link or create a project for `@your-org/tinyos`, confirm **`Y`**. This adds `extra.eas.projectId` into `app.json` (required for `getExpoPushTokenAsync` APNs tokens).

---

## Step 1: Configure Secrets & Environment Variables in EAS

Never commit `.env`, `.p8` keys, `.p12` certificates, or provisioning profiles. Push your client variables to EAS Environments for `development`, `preview`, and `production`:

```powershell
eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value "https://your-project-ref.supabase.co" --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "your-anon-key" --visibility sensitive
eas env:create --environment preview --name EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY --value "pk_test_..." --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_ENABLE_DEMO_FALLBACK --value "true" --visibility plaintext
```

Repeat for `--environment development` and `--environment production` (using `pk_live_...` and `EXPO_PUBLIC_ENABLE_DEMO_FALLBACK=false` in production if desired, or keep demo fallback gated for App Review if needed).

---

## Step 2: Register Your Physical iPhone (For `development` and `preview` Internal Builds)

Because `development` and `preview` use `"distribution": "internal"` (Ad-Hoc provisioning), Apple requires your iPhone's UDID in the provisioning profile:

```powershell
eas device:create
```

1. Select **`Website (QR code)`** when asked how to register the device.
2. Scan the QR code with your iPhone's Camera app -> tap **Allow** to download the configuration profile.
3. On your iPhone, go to **Settings -> General -> VPN & Device Management -> Expo Device Registration -> Install**.
4. Your iPhone UDID appears in the terminal automatically.

---

## Step 3: Run the First Cloud Build (`preview`)

Run:

```powershell
eas build --platform ios --profile preview
```

### Exact Prompts & What to Choose

1. **`Log in to your Apple account?`** -> Type **`Y`**.
2. **`Apple ID:`** -> Enter your Apple Developer email, then your password.
3. **Two-Factor Authentication (`2FA`):**
   - Apple sends a 6-digit code to your iPhone/trusted device.
   - Type the 6-digit code into the terminal and press **Enter**.
4. **`Select Team`:** (Only if you belong to multiple Apple Developer teams) -> Arrow-key to your **TechAxis-Global** / company team and press **Enter**.
5. **`Generate a new Apple Distribution Certificate?`** -> Press **`Y`** (EAS creates and securely stores it on Expo servers; do not download/commit it).
6. **`Generate a new Apple Push Notifications service key?`** (if prompted now or via `eas credentials`) -> Press **`Y`**. EAS automatically generates and links your APNs `.p8` key so `expo-notifications` works on iOS!
7. **`Select devices for Ad-Hoc provisioning profile`:** -> Press **`Space`** to select your registered iPhone(s), then **`Enter`**.
8. **`Generate a new Apple Provisioning Profile?`** -> Press **`Y`**.
9. EAS uploads your project snapshot, runs `npx expo prebuild --platform ios` + CocoaPods + Xcode in the cloud, and prints a **build status URL** and QR code.
10. When the build finishes (~10-15 min), scan the **Install QR Code** on your iPhone (or open the EAS link in Safari on iPhone) -> tap **Install**.
11. If iOS shows *"Developer Mode Required"* on first run: open **Settings -> Privacy & Security -> Developer Mode -> On** and restart your iPhone.

---

## Step 4: Set Up APNs, Sign in with Apple & Apple Pay (Manual Apple Developer Portal Steps)

1. **APNs Push Key (if not auto-created during build):**
   ```powershell
   eas credentials --platform ios
   ```
   Choose **production** (or **preview**) -> **Push Notifications: Manage your Apple Push Notifications Key** -> **Set up a new Push Key** -> let EAS generate and upload it.
2. **Sign in with Apple (Required for Supabase Apple Auth):**
   - In [Apple Developer Portal -> Certificates, Identifiers & Profiles -> Identifiers](https://developer.apple.com/account/resources/identifiers/list), select **`com.techaxis-global.tinyos`** and confirm **Sign in with Apple** is checked.
   - Create a **Services ID** (e.g. `com.techaxis-global.tinyos.auth`) with your Supabase callback URL (`https://<your-project>.supabase.co/auth/v1/callback`), create an Apple Sign-In **Key (`.p8`)**, and paste the Key ID, Team ID, Services ID, and `.p8` secret into **Supabase Dashboard -> Authentication -> Providers -> Apple**.
3. **Apple Pay Merchant ID (Stripe Connect):**
   - In Apple Developer Portal -> **Identifiers -> Merchant IDs**, register **`merchant.com.techaxis-global.tinyos`**.
   - In Stripe Dashboard -> **Settings -> Payment methods -> Apple Pay**, follow Stripe's 1-click CSR download -> upload the `.cer` generated in Apple Developer Portal under your Merchant ID.

---

## Step 5: TestFlight & `eas submit --platform ios`

Internal Ad-Hoc builds (`preview`) do not use TestFlight. To distribute through **TestFlight** and submit to the **App Store**, build and submit with the `production` profile:

1. **Create the App Record in App Store Connect (one-time):**
   - Go to <https://appstoreconnect.apple.com> -> **My Apps -> `+` -> New App**.
   - Platform: **iOS**, Name: **TinyOs**, Bundle ID: **`com.techaxis-global.tinyos`**, SKU: `tinyos-ios`.
2. **Build for App Store / TestFlight:**
   ```powershell
   eas build --platform ios --profile production
   ```
3. **Submit the Build to TestFlight:**
   ```powershell
   eas submit --platform ios --profile production --latest
   ```
   - Log in with your Apple ID / App-Specific Password when prompted (or let EAS manage an App Store Connect API Key).
   - Once uploaded (~5-10 min processing in App Store Connect), go to **App Store Connect -> TinyOs -> TestFlight**.
4. **Add Yourself & Internal Testers (Instant, No Apple Review Needed):**
   - Under **TestFlight -> Users and Access -> Internal Testing -> `+`**, create an **Internal Group** (e.g. `Core Team`) and add yourself and staff members (they must have an App Store Connect user role such as Admin, Developer, or App Manager).
   - Install the **TestFlight** app from the iOS App Store on your iPhone and accept the email invite.
5. **Add External Testers (Parents / Pilot Centers):**
   - Under **TestFlight -> External Testing -> `+`**, create a group (e.g. `Pilot Parents`), add tester emails or generate a **Public Link**, select the build, and fill in **Test Information** (beta app description, feedback email, and demo credentials). The first build in a new version goes through a quick Beta App Review (usually <24h).
