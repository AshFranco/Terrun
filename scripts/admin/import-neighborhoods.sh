#!/usr/bin/env bash
# #217 (D-75): loads or corrects the boundaries of neighborhoods from a GeoJSON FeatureCollection, such as
# docs/producto/barrios/barrios-santo-domingo.geojson. Swagger is off in production (LLD §7.3), so this is the way to do
# it there. A neighborhood is identified by its country and slug: the ones in the file are created or updated, the
# others stay as they are. The zones that change neighborhood and the crowns involved are recalculated in the same request.
#
# Usage:
#   TERRUN_API=https://<api>/api/v1 TERRUN_EMAIL=admin@example.com scripts/admin/import-neighborhoods.sh <file.geojson>
#
# The admin account must have role admin. Its password is read from TERRUN_PASSWORD or asked without echo; it never
# goes on the command line. Needs curl and jq.
set -euo pipefail

api="${TERRUN_API:-http://localhost:5080/api/v1}"
email="${TERRUN_EMAIL:?Set TERRUN_EMAIL to the admin account}"
file="${1:?Give the GeoJSON file to import}"

jq -e '.type == "FeatureCollection" and (.features | length > 0)' "$file" >/dev/null \
  || { echo "${file} is not a GeoJSON FeatureCollection with features." >&2; exit 1; }
jq -r '.features[].properties | "  \(.country) \(.city) \(.slug) (\(.name))"' "$file"
read -r -p "Import these neighborhoods into ${api}? Type IMPORT to confirm: " answer
if [[ "$answer" != "IMPORT" ]]; then
  echo "Nothing was imported." >&2
  exit 1
fi

if [[ -z "${TERRUN_PASSWORD:-}" ]]; then
  read -r -s -p "Password for ${email}: " TERRUN_PASSWORD
  echo >&2
fi

login_body="$(jq -n --arg email "$email" --arg password "$TERRUN_PASSWORD" '{email: $email, password: $password}')"
token="$(curl -fsS -X POST "${api}/auth/login" -H 'Content-Type: application/json' --data @- <<<"$login_body" | jq -r '.accessToken')"

response="$(curl -sS -X POST "${api}/admin/neighborhoods/import" -H "Authorization: Bearer ${token}" \
  -H 'Content-Type: application/json' --data-binary "@${file}" -w '\n%{http_code}')"
status="${response##*$'\n'}"
response="${response%$'\n'*}"
if [[ "$status" -ge 400 ]]; then
  echo "HTTP ${status}: ${response}" >&2
  exit 1
fi

echo "$response" | jq '{created, updated, unchanged, zonesReassigned}'
