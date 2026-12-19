#!/usr/bin/env bash
# Smoke test of the backend stories merged in S6 (CTZ-94 neighborhoods, #219 account deletion, CTZ-77a moderation),
# for QA to run before marking them as verified. It registers one disposable runner (an @example.test email that
# receives nothing) and only reads, except for that registration. It does not need an admin account: the admin paths
# are checked to refuse a runner; the happy path of #219 and CTZ-77a needs the admin scripts in scripts/admin and
# scripts/moderation.
#
# Usage: TERRUN_API=https://terrun-api-qa.onrender.com/api/v1 scripts/qa/smoke-s6.sh
# Needs curl and jq. Prints one line per check and ends with the number of failures (exit code 1 if any).
set -uo pipefail

api="${TERRUN_API:-https://terrun-api-qa.onrender.com/api/v1}"
base="${api%/api/v1}"
# The Distrito Nacional, where the 6 neighborhoods of D-72 are
bbox="-70.05,18.40,-69.85,18.55"
failures=0
status=""
body=""
token=""

check() { # check <description> <command>: OK when the command succeeds
  local description="$1"
  shift
  if "$@"; then echo "OK    ${description}"; else echo "FALLA ${description}"; failures=$((failures + 1)); fi
}

status_is() { [[ "$status" == "$1" ]]; }

# answers <status> <jq filter>: the last call answered that status and its body passes the filter
answers() { [[ "$status" == "$1" ]] && jq -e "$2" <<<"$body" >/dev/null 2>&1; }

call() { # call <method> <path> [token] [json body] -> sets status and body
  local args=(-sS -X "$1" "${api}$2" -w '\n%{http_code}')
  [[ -n "${3:-}" ]] && args+=(-H "Authorization: Bearer $3")
  [[ -n "${4:-}" ]] && args+=(-H 'Content-Type: application/json' --data "$4")
  local response
  response="$(curl "${args[@]}" 2>/dev/null)"
  status="${response##*$'\n'}"
  body="${response%$'\n'*}"
}

# Render's free plan sleeps: the first call can take a minute
health="$(curl -sS --max-time 120 "${base}/health" 2>/dev/null)"
check "La API responde /health (${health:-sin respuesta})" test "$health" = "Healthy"

call GET /legal/current
legal_ids="$(jq -c '[.[].id]' <<<"$body" 2>/dev/null)"
check "/legal/current trae los documentos vigentes (${status})" answers 200 'length > 0'

suffix="$(uuidgen | tr -d '-' | tr '[:upper:]' '[:lower:]')"
email="qa-smoke-${suffix}@example.test"
password="Qa-smoke-${suffix:0:12}!"
call POST /auth/register "" "$(jq -n --arg e "$email" --arg p "$password" --arg h "qa${suffix:0:18}" --argjson l "${legal_ids:-[]}" \
  '{email: $e, password: $p, displayName: "QA smoke", handle: $h, acceptedLegalDocumentIds: $l, appVersion: "smoke", device: "smoke"}')"
token="$(jq -r '.accessToken // empty' <<<"$body" 2>/dev/null)"
check "Registro de la cuenta descartable (${status})" answers 201 '.accessToken'

echo "-- CTZ-94 barrios"
call GET "/neighborhoods?bbox=${bbox}" "$token"
check "/neighborhoods del Distrito Nacional devuelve 6 barrios (${status})" answers 200 '.features | length == 6'
check "Cada barrio trae MultiPolygon, id, name, slug y ruler" answers 200 \
  'all(.features[]; .geometry.type == "MultiPolygon" and (.properties | has("id") and has("name") and has("slug") and has("ruler")))'
id="$(jq -r '.features[0].properties.id // empty' <<<"$body" 2>/dev/null)"

call GET "/neighborhoods/${id:-none}" "$token"
check "/neighborhoods/{id} trae el detalle sin posición para un corredor nuevo (${status})" answers 200 \
  'has("top") and has("minZonesForRuler") and has("center") and .myRank == null and .myZonesOwned == 0'
call GET "/neighborhoods/00000000-0000-0000-0000-000000000000" "$token"
check "Un barrio que no existe da 404 (${status})" status_is 404
call GET "/neighborhoods?bbox=1,2,3" "$token"
check "Un bbox mal formado da 400 en errors.bbox (${status})" answers 400 '.errors.bbox'
call GET "/neighborhoods?bbox=${bbox}"
check "Sin sesión, /neighborhoods da 401 (${status})" status_is 401
call GET /me/neighborhoods "$token"
check "/me/neighborhoods de un corredor nuevo es una lista vacía (${status})" answers 200 '. == []'

echo "-- #219 borrado de cuenta"
call POST /admin/account-deletions "$token" "$(jq -n --arg e "$email" '{email: $e}')"
check "Un corredor no puede pedir borrados (${status}, se espera 403)" status_is 403
call POST /admin/account-deletions "" "$(jq -n --arg e "$email" '{email: $e}')"
check "Sin sesión da 401 (${status})" status_is 401

echo "-- CTZ-77a moderación"
call GET "/admin/reviews?status=pending" "$token"
check "Un corredor no puede ver la cola de revisión (${status}, se espera 403)" status_is 403

if [[ -n "$token" ]]; then
  echo "Cuenta descartable: ${email} (queda en QA; se puede borrar con scripts/admin/delete-account.sh)"
fi
echo "Fallas: ${failures}"
[[ "$failures" -eq 0 ]]
