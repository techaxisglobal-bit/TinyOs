# TinyOs Backend (Supabase)

Self-contained Supabase backend containing Postgres schema migrations, strict multi-tenant RLS policies, demo seed data, and Deno Edge Functions.

## Structure
- `supabase/config.toml` — Local Supabase CLI config & function settings
- `supabase/migrations/` — Ordered SQL schema, auth/onboarding, storage, and strict RBAC RLS migrations
- `supabase/seed.sql` — Realistic seed data for local/dev testing
- `supabase/functions/` — Edge Functions (`auth-send-email`, `parent-register`, `org-create`, `invite-lookup`, `invite-create`, `invite-redeem`, `invite-revoke`, `send-notification`, `stripe-payment-sheet`, `stripe-webhook`, `billing-cron`, `privacy-export-delete`)

## Deployment Commands

Run all commands from inside the `backend/` folder:

```bash
cd backend
supabase link --project-ref <your-project-ref>
supabase db push
```

Set Edge Function secrets from `backend/.env` (copy `.env.example` to `.env`, never commit):

```bash
npx --yes supabase secrets set --env-file .env
```

Deploy all Edge Functions (or run `./scripts/deploy-supabase.sh ywmtzhcyhmrqpbvikmqt`):

```bash
supabase functions deploy auth-send-email parent-register org-create invite-lookup invite-create invite-redeem invite-revoke send-notification stripe-payment-sheet stripe-webhook billing-cron privacy-export-delete
```

### Auth Signup & Sign-In Emails (Microsoft Graph / 365 SMTP)
- **Recommended (HTTPS Microsoft Graph):** Enable Supabase **Authentication → Hooks → Send Email Hook**, point it to your deployed `auth-send-email` Edge Function, and store the generated `v1,whsec_...` secret as `SEND_EMAIL_HOOK_SECRET` in Supabase secrets.
- **Alternative (Custom SMTP):** In Supabase **Authentication → Email → SMTP Settings**, enable Custom SMTP and enter `MICROSOFT_SMTP_HOST`, `MICROSOFT_SMTP_PORT`, `MICROSOFT_SMTP_USER`, `MICROSOFT_SMTP_PASS`, and `MICROSOFT_SMTP_FROM` from `backend/.env`.
