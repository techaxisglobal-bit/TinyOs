# TinyOs — App Store Submission Checklist & Metadata Pack

---

## 1. Legal & Domain Placeholders (Replace Before Submission)

Update these in App Store Connect and in [app.json](file:///Users/shashidargade/Desktop/TinyOs-main/app.json) (`ios.associatedDomains`):
- **Privacy Policy URL (Required):** `https://tinyos.example.com/privacy`
- **Terms of Service URL (Required):** `https://tinyos.example.com/terms`
- **Support URL (Required):** `https://tinyos.example.com/support`
- **Universal Links AASA (`/.well-known/apple-app-site-association`):** Host on `tinyos.example.com` with `appIDs: ["<APPLE_TEAM_ID>.com.techaxis-global.tinyos"]` and `paths: ["/join/*", "/auth/callback", "/verify-email", "/reset-password"]`.

---

## 2. App Privacy ("Nutrition Label") Answers

In **App Store Connect -> App Privacy**, declare the following collected data types:

| Data Category | Collected? | Linked to User? | Used for Tracking? | Purpose in TinyOs |
| :--- | :--- | :--- | :--- | :--- |
| **Contact Info** (Name, Email, Phone Number) | **Yes** | Yes | **No** | Account authentication, staff/parent invites, authorized pickup verification, urgent notifications |
| **User Content** (Photos / Videos, Messages) | **Yes** | Yes | **No** | Classroom daily report photos (private signed URLs) and parent-teacher encrypted messaging |
| **Financial Info / Purchase History** | **Yes** | Yes | **No** | Childcare tuition invoices and receipts processed via **Stripe Connect** (no raw card numbers stored in TinyOs) |
| **Identifiers** (User ID, Device Push Token) | **Yes** | Yes | **No** | Multi-tenant RLS isolation (`organization_id`) and APNs/Expo push delivery |
| **Sensitive Info / Child Info** (Child First/Last Name, DOB, Allergies, Medical Notes, Attendance) | **Yes** (entered by centers/parents) | Yes | **No** | Childcare attendance, classroom ratios, safety/allergy alerts, and daily logs |
| **Tracking / Ads (IDFA)** | **No** | — | **No** | TinyOs contains **no ads**, **no third-party ad SDKs**, and **no cross-app tracking** |

---

## 3. Age Rating & COPPA Compliance Notes

- **Account Holders:** **Parents/Guardians, Teachers, and Childcare Center Directors** (adults 18+) are the sole account holders. Children never create accounts, never log in, and never use the app directly.
- **App Store Age Rating Questionnaire:**
  - Set content descriptors to **None** across violence, mature themes, gambling, etc. -> **4+ Age Rating**.
  - **Do NOT check "Made for Kids" (Kids Category)** unless you intend for children themselves to operate the app, because Kids Category prohibits standard analytics/Stripe links/external auth flows without a parental gate on every external link. TinyOs is a **parent/staff childcare management tool** (like Brightwheel / Procare).
- **COPPA Considerations:**
  - TinyOs includes an explicit **Family Privacy & COPPA Consent** step during parent onboarding ([onboarding.tsx](file:///Users/shashidargade/Desktop/TinyOs-main/src/app/(auth)/onboarding.tsx)) and in-app **Export My Family Data** + **Request Data Deletion** controls ([family.tsx](file:///Users/shashidargade/Desktop/TinyOs-main/src/app/(parent)/family.tsx)).
  - Child media is stored in private buckets accessed via short-lived signed URLs scoped by `organization_id` and guardian links.
  - Ensure your hosted Privacy Policy explicitly describes verifiable parental consent, data retention, and deletion workflows under COPPA.

---

## 4. Required App Store Screenshot Sizes

Capture screenshots on TestFlight / EAS builds (or upload resized frames matching Apple's required pixel dimensions):

| Device Class | Requirement | Exact Resolution (Portrait) |
| :--- | :--- | :--- |
| **iPhone 6.9" Display** (iPhone 16 Pro Max / 17 Pro Max) | **Required** | `1320 x 2868 px` (or `1290 x 2796 px` / `1260 x 2736 px`) |
| **iPhone 6.5" Display** (iPhone 14 Plus / 15 Plus / XS Max) | **Required** (if 6.9" not scaled down) | `1284 x 2778 px` (or `1242 x 2688 px`) |
| **iPad 13" Display** (`supportsTablet: true` is enabled) | **Required** | `2064 x 2752 px` (or `2048 x 2732 px`) |

*(Recommended 5–6 screenshots per size: Parent Today Living Timeline, Teacher Classroom Check-In Bubbles, Director Center Pulse & Ratios, Parent Tuition Billing & Receipt, Authorized Pickup Kiosk / Messaging.)*

---

## 5. App Review Notes Template (Paste into App Store Connect)

```text
Thank you for reviewing TinyOs!

1. WHO USES TINYOS:
TinyOs is a B2B2C childcare center management app used strictly by adult Parents/Guardians, Teachers, and Center Directors. Children do not create accounts or use the app.

2. DEMO ACCOUNTS (FULL ACCESS WITHOUT INVITE CODE):
On the Sign In screen, enter any of these credentials (or use the sandbox demo sign-in if configured for review):
- Parent Role:   email: parent@demo.tinyos   | password: [SET_REVIEW_PASSWORD]
- Teacher Role:  email: teacher@demo.tinyos  | password: [SET_REVIEW_PASSWORD]
- Director Role: email: admin@demo.tinyos    | password: [SET_REVIEW_PASSWORD]

To test Invite Redemption:
- Parent Invite Code:  SB7K2P (Child confirmation first name: Milo)
- Teacher Invite Code: ST4M9R

3. PAYMENTS & GUIDELINE 3.1.3(e) (PHYSICAL CHILDCARE TUITION):
TinyOs uses Stripe Connect (card, ACH, and Apple Pay) solely for parents to pay real-world physical childcare tuition invoices owed to their child's licensed daycare/preschool center. No digital goods, unlocked app features, or digital subscriptions are sold inside the app, so In-App Purchase (IAP) does not apply per App Store Review Guideline 3.1.3(e) (Goods and Services Outside of the App).

4. PERMISSIONS:
- Camera: Used by teachers to scan authorized pickup QR codes and take classroom photos.
- Photo Library (Read/Add): Used to attach or save classroom daily-report photos.
- Face ID: Optional local session lock to protect children's private records on shared family/staff devices.
- Notifications: Optional alerts for check-ins, incident reports, and teacher messages.
- Microphone is NOT requested or used.
```

---

## 6. CI-Ready Pre-Submission & Release Checklist

- [ ] `npm run typecheck` passes (`0` errors)
- [ ] `npm run lint` passes (`0` errors)
- [ ] `npm test` passes (all unit tests green)
- [ ] `npx expo install --check` passes (`0` mismatches)
- [ ] `npx expo-doctor` passes (`20/20` checks)
- [ ] `eas env:list` verifies production `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`
- [ ] `app.json` has final `associatedDomains` and Privacy/Terms URLs updated
- [ ] Real iPhone EAS `development` build tested with Maestro:
  ```powershell
  maestro test -e APP_ID=com.techaxis-global.tinyos maestro/
  ```
- [ ] `eas build --platform ios --profile production` succeeded
- [ ] `eas submit --platform ios --profile production --latest` processed in App Store Connect
- [ ] Internal + External TestFlight smoke check passed (Apple Sign-In, Face ID lock, Push Notification test alert, Stripe PaymentSheet/Apple Pay, Dark Mode, VoiceOver, Dynamic Type)
