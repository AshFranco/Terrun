#!/usr/bin/env bash
# D-76: lists or changes the parameters of the game (system_setting). Swagger is off in production (LLD §7.3), so this
# is the way to do it there. A change takes effect at once and is audited with the previous value.
#
# Usage:
#   TERRUN_API=https://<api>/api/v1 TERRUN_EMAIL=admin@example.com scripts/admin/settings.sh list
#   TERRUN_API=https://<api>/api/v1 TERRUN_EMAIL=admin@example.com scripts/admin/settings.sh set <key> '<json value>'
#     e.g. set xp.steal 45   or   set xp.level_curve '{"base":100,"exponent":1.5}'
#
# The admin account must have role admin. Its password is read from TERRUN_PASSWORD or asked without echo; it never
# goes on the command line. Needs curl and jq.
set -euo pipefail

api="${TERRUN_API:-http://localhost:5080/api/v1}"
email="${TERRUN_EMAIL:?Set TERRUN_EMAIL to the admin account}"
command="${1:?Give list or set}"

if [[ "$command" == "set" ]]; then
  key="${2:?Give the key of the parameter}"
  value="${3:?Give the new value as JSON}"
  body="$(jq -n --argjson value "$value" '{value: $value}')" || { echo "The value is not valid JSON." >&2; exit 1; }
  read -r -p "Set ${key} to ${value} on ${api}? Type SET to confirm: " answer
  if [[ "$answer" != "SET" ]]; then
    echo "Nothing was changed." >&2
    exit 1
  fi
elif [[ "$command" != "list" ]]; then
  echo "Unknown command ${command}: use list or set." >&2
  exit 1
fi

if [[ -z "${TERRUN_PASSWORD:-}" ]]; then
  read -r -s -p "Password for ${email}: " TERRUN_PASSWORD
  echo >&2
fi

login_body="$(jq -n --arg email "$email" --arg password "$TERRUN_PASSWORD" '{email: $email, password: $password}')"
token="$(curl -fsS -X POST "${api}/auth/login" -H 'Content-Type: application/json' --data @- <<<"$login_body" | jq -r '.accessToken')"

if [[ "$command" == "list" ]]; then
  response="$(curl -sS "${api}/admin/settings" -H "Authorization: Bearer ${token}" -w '\n%{http_code}')"
else
  response="$(curl -sS -X PUT "${api}/admin/settings/${key}" -H "Authorization: Bearer ${token}" \
    -H 'Content-Type: application/json' --data @- -w '\n%{http_code}' <<<"$body")"
fi
status="${response##*$'\n'}"
response="${response%$'\n'*}"
if [[ "$status" -ge 400 ]]; then
  echo "HTTP ${status}: ${response}" >&2
  exit 1
fi

if [[ "$command" == "list" ]]; then
  echo "$response" | jq -r '.[] | "\(.key) = \(.value | tojson)\(if .isPublic then "  (public)" else "" end)"'
else
  echo "$response" | jq '{key, value, updatedAt}'
fi
