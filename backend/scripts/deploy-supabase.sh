#!/usr/bin/env bash
set -euo pipefail

PROJECT_REF="${1:-ywmtzhcyhmrqpbvikmqt}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${BACKEND_DIR}"

echo "Linking Supabase project: ${PROJECT_REF}"
npx --yes supabase link --project-ref "${PROJECT_REF}"

echo "Applying SQL migrations..."
npx --yes supabase db push

if [[ -f "${BACKEND_DIR}/.env" ]]; then
  echo "Syncing non-reserved secrets from backend/.env to Supabase Edge Functions..."
  TMP_ENV="$(mktemp)"
  trap 'rm -f "${TMP_ENV}"' EXIT
  grep -vE '^(SUPABASE_|#|$)' "${BACKEND_DIR}/.env" > "${TMP_ENV}" || true
  if [[ -s "${TMP_ENV}" ]]; then
    npx --yes supabase secrets set --env-file "${TMP_ENV}"
  fi
fi

echo "Deploying TinyOs Edge Functions..."
npx --yes supabase functions deploy \
  auth-send-email \
  parent-register \
  org-create \
  invite-lookup \
  invite-create \
  invite-redeem \
  invite-revoke \
  send-notification \
  stripe-payment-sheet \
  stripe-webhook \
  billing-cron \
  privacy-export-delete

echo "Done! Verify Auth Redirect URLs and Google/Apple providers in Supabase Dashboard."
