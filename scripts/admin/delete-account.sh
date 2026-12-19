#!/usr/bin/env bash
# #219 (D-73): deletes the account that asked for it by email at privacidad@terrun-info.com. Swagger is off in
# production (LLD §7.3), so this is the way to do it there. The account is blocked at once; AccountDeletionJob purges its
# data and anonymizes it within the hour (the Privacy Policy promises 24 hours). It cannot be undone.
#
# Usage:
#   TERRUN_API=https://<api>/api/v1 TERRUN_EMAIL=admin@example.com scripts/admin/delete-account.sh <email of the account>
#
# The admin account must have role admin. Its password is read from TERRUN_PASSWORD or asked without echo; it never
# goes on the command line. Needs curl and jq.
set -euo pipefail

api="${TERRUN_API:-http://localhost:5080/api/v1}"
email="${TERRUN_EMAIL:?Set TERRUN_EMAIL to the admin account}"
target="${1:?Give the email of the account to delete}"

read -r -p "Delete the account ${target} on ${api}? This cannot be undone. Type DELETE to confirm: " answer
if [[ "$answer" != "DELETE" ]]; then
  echo "Nothing was deleted." >&2
  exit 1
fi

if [[ -z "${TERRUN_PASSWORD:-}" ]]; then
  read -r -s -p "Password for ${email}: " TERRUN_PASSWORD
  echo >&2
fi

login_body="$(jq -n --arg email "$email" --arg password "$TERRUN_PASSWORD" '{email: $email, password: $password}')"
token="$(curl -fsS -X POST "${api}/auth/login" -H 'Content-Type: application/json' --data @- <<<"$login_body" | jq -r '.accessToken')"

body="$(jq -n --arg email "$target" '{email: $email}')"
response="$(curl -sS -X POST "${api}/admin/account-deletions" -H "Authorization: Bearer ${token}" \
  -H 'Content-Type: application/json' --data @- -w '\n%{http_code}' <<<"$body")"
status="${response##*$'\n'}"
response="${response%$'\n'*}"
if [[ "$status" -ge 400 ]]; then
  echo "HTTP ${status}: ${response}" >&2
  exit 1
fi

echo "$response" | jq '{userId, requestedAt, purgeBy}'
