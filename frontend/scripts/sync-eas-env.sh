#!/usr/bin/env bash
set -euo pipefail

ENVIRONMENT="${1:-development}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${FRONTEND_DIR}/.env"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "Missing ${ENV_FILE}. Copy .env.example to .env first."
  exit 1
fi

cd "${FRONTEND_DIR}"

echo "Syncing EXPO_PUBLIC_* variables from .env to EAS environment: ${ENVIRONMENT}"
while IFS='=' read -r key value; do
  [[ -z "${key}" || "${key}" =~ ^# ]] && continue
  if [[ "${value}" == *"your-"* || "${value}" == *"placeholder"* ]]; then
    echo "Skipping placeholder variable: ${key}"
    continue
  fi
  npx --yes eas-cli env:create \
    --environment "${ENVIRONMENT}" \
    --name "${key}" \
    --value "${value}" \
    --visibility plaintext \
    --force
done < "${ENV_FILE}"

echo "Finished syncing EAS environment variables for ${ENVIRONMENT}."
