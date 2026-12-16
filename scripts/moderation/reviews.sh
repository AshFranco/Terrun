#!/usr/bin/env bash
# CTZ-77a (D-70): moderates the activities in review from the terminal. Swagger is off in production (LLD §7.3),
# so this is the way to list, approve or reject them there.
#
# Usage:
#   TERRUN_API=https://<api>/api/v1 TERRUN_EMAIL=moderator@example.com scripts/moderation/reviews.sh list [pending|approved|rejected]
#   ... scripts/moderation/reviews.sh approve <reviewId> ["note"]
#   ... scripts/moderation/reviews.sh reject  <reviewId> ["note"]
#
# The account must have role moderator or admin. The password is read from TERRUN_PASSWORD or asked without echo;
# it never goes on the command line. Needs curl and jq.
set -euo pipefail

api="${TERRUN_API:-http://localhost:5080/api/v1}"
email="${TERRUN_EMAIL:?Set TERRUN_EMAIL to the moderator account}"
command="${1:-list}"

if [[ -z "${TERRUN_PASSWORD:-}" ]]; then
  read -r -s -p "Password for ${email}: " TERRUN_PASSWORD
  echo >&2
fi

login_body="$(jq -n --arg email "$email" --arg password "$TERRUN_PASSWORD" '{email: $email, password: $password}')"
token="$(curl -fsS -X POST "${api}/auth/login" -H 'Content-Type: application/json' --data @- <<<"$login_body" | jq -r '.accessToken')"

call() {
  local method="$1" path="$2" body="${3:-}"
  local args=(-sS -X "$method" "${api}${path}" -H "Authorization: Bearer ${token}" -w '\n%{http_code}')
  if [[ -n "$body" ]]; then
    args+=(-H 'Content-Type: application/json' --data @-)
  fi

  local response status
  response="$(curl "${args[@]}" <<<"$body")"
  status="${response##*$'\n'}"
  response="${response%$'\n'*}"
  if [[ "$status" -ge 400 ]]; then
    echo "HTTP ${status}: ${response}" >&2
    exit 1
  fi
  echo "$response"
}

case "$command" in
  list)
    status="${2:-pending}"
    call GET "/admin/reviews?status=${status}&limit=100" | jq -r '
      if length == 0 then "No reviews." else
      (["REVIEW", "RUNNER", "STARTED", "KM", "PACE_S_KM", "RULES"] | @tsv),
      (.[] | [.id, "@" + .activity.handle, .activity.startedAt,
              ((.activity.distanceM // 0) / 1000 | . * 100 | round / 100),
              (.activity.avgPaceSPerKm // "-"),
              ([.violatedRules[] | "\(.rule)=\(.value) (limit \(.limit))"] | join("; "))] | @tsv)
      end' | column -t -s $'\t'
    ;;
  approve | reject)
    review="${2:?Give the review id}"
    body="$(jq -n --arg decision "$command" --arg note "${3:-}" '{decision: $decision} + (if $note == "" then {} else {note: $note} end)')"
    call POST "/admin/reviews/${review}/resolve" "$body" | jq '{id, status, activity: .activity.id, resolvedAt}'
    ;;
  *)
    echo "Unknown command '${command}'. Use list, approve or reject." >&2
    exit 2
    ;;
esac
