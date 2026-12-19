#!/usr/bin/env bash
# D-77: lists the global challenges or creates one from a JSON file. Swagger is off in production (LLD §7.3), so this is
# the way to do it there (CTZ-73: the first challenge of the demo).
#
# Usage:
#   TERRUN_API=https://<api>/api/v1 TERRUN_EMAIL=admin@example.com scripts/admin/challenges.sh list
#   TERRUN_API=https://<api>/api/v1 TERRUN_EMAIL=admin@example.com scripts/admin/challenges.sh create <challenge.json>
#
# challenge.json (LLD §3.3): {"title": "...", "description": "...", "metric": "distance_m", "goal": 21000,
#   "startsAt": "2027-01-04T04:00:00Z", "endsAt": "2027-01-11T04:00:00Z", "xp": 150, "recurrenceDays": 7}
# metric: distance_m, activities, zones_conquered or zones_owned; recurrenceDays is optional.
#
# The admin account must have role admin. Its password is read from TERRUN_PASSWORD or asked without echo; it never
# goes on the command line. Needs curl and jq.
set -euo pipefail

api="${TERRUN_API:-http://localhost:5080/api/v1}"
email="${TERRUN_EMAIL:?Set TERRUN_EMAIL to the admin account}"
command="${1:?Give list or create}"

if [[ "$command" == "create" ]]; then
  file="${2:?Give the JSON file of the challenge}"
  jq -e 'type == "object"' "$file" >/dev/null || { echo "${file} is not a JSON object." >&2; exit 1; }
  jq . "$file"
  read -r -p "Create this challenge on ${api}? Type CREATE to confirm: " answer
  if [[ "$answer" != "CREATE" ]]; then
    echo "Nothing was created." >&2
    exit 1
  fi
elif [[ "$command" != "list" ]]; then
  echo "Unknown command ${command}: use list or create." >&2
  exit 1
fi

if [[ -z "${TERRUN_PASSWORD:-}" ]]; then
  read -r -s -p "Password for ${email}: " TERRUN_PASSWORD
  echo >&2
fi

login_body="$(jq -n --arg email "$email" --arg password "$TERRUN_PASSWORD" '{email: $email, password: $password}')"
token="$(curl -fsS -X POST "${api}/auth/login" -H 'Content-Type: application/json' --data @- <<<"$login_body" | jq -r '.accessToken')"

if [[ "$command" == "list" ]]; then
  response="$(curl -sS "${api}/admin/challenges" -H "Authorization: Bearer ${token}" -w '\n%{http_code}')"
else
  response="$(curl -sS -X POST "${api}/admin/challenges" -H "Authorization: Bearer ${token}" \
    -H 'Content-Type: application/json' --data-binary "@${file}" -w '\n%{http_code}')"
fi
status="${response##*$'\n'}"
response="${response%$'\n'*}"
if [[ "$status" -ge 400 ]]; then
  echo "HTTP ${status}: ${response}" >&2
  exit 1
fi

if [[ "$command" == "list" ]]; then
  echo "$response" | jq -r '.[] | "\(.id)  \(if .isActive then "active   " else "inactive " end) \(.startsAt[0:10]) → \(.endsAt[0:10])  \(.participants) joined  \(.title)"'
else
  echo "$response" | jq '{id, title, startsAt, endsAt, isActive}'
fi
