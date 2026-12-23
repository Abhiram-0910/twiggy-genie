#!/usr/bin/env bash
set -euo pipefail

# Runs one local PGlite order in each protocol era. Output contains test facts only.
base=http://127.0.0.1:3001
inspector=(npx --yes @modelcontextprotocol/inspector@2.20.0)
if [[ -n ${TWIGGY_INSPECTOR_BIN:-} ]]; then inspector=("$TWIGGY_INSPECTOR_BIN"); fi
wire=$(mktemp)
trap 'unlink "$wire"' EXIT
preload="$PWD/tests/hidden/inspector-wire.mjs"

for era in legacy modern; do
  token=$(curl -fsS "$base/api/eval/token" -H 'content-type: application/json' \
    -d '{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500}' | jq -er '.token')
  : > "$wire"
  cli() {
    TWIGGY_INSPECTOR_WIRE="$wire" NODE_OPTIONS="--import=$preload" \
      "${inspector[@]}" --cli "$base/mcp" --transport http --protocol-era "$era" \
      --header "Authorization: Bearer $token" --format json "$@"
  }
  call() {
    cli --method tools/call --tool-name "$1" --tool-args-json "$2" |
      jq -e '(.result // .).structuredContent | select(.ok == true)'
  }
  printf '\n%s MCP\n' "$era"
  tools=$(cli --method tools/list | jq -ec '(.result // .).tools | select(length == 9)')
  jq -ec 'map(.name)' <<< "$tools"
  if [[ "$era" == modern && -n ${TWIGGY_INSPECTOR_SCHEMA_FILE:-} ]]; then
    printf '%s\n' "$tools" > "$TWIGGY_INSPECTOR_SCHEMA_FILE"
  fi
  call search_restaurants '{"query":"Chaat Hub 1 Mysore Masala Dosa","cuisine":"South Indian","max_price":343,"max_eta_minutes":38}' |
    jq -ec '[.restaurants[].dishes[] | select(.dish_id == "D0001")][0] | select(.eta_minutes == 38) | {dish_id, price, eta_minutes}'
  call add_to_cart '{"dish_id":"D0001","quantity":1}' | jq -ec '{item_count,total}'
  preview=$(call preview_order '{}')
  jq -ec '{receipt_total:.receipt.total,eta_minutes:.receipt.delivery.eta_minutes,confirmation_id:"[redacted]"}' <<< "$preview"
  approval=$(jq -ec '{confirmation_id}' <<< "$preview")
  order=$(call place_order "$approval")
  jq -ec 'select(.status == "PLACED" and .total == 343) | {placed:.status,total}' <<< "$order"
  call track_order "$(jq -ec '{order_id}' <<< "$order")" |
    jq -ec --arg id "$(jq -er '.order_id' <<< "$order")" 'select(.order_id == $id) | {tracked:.status,eta_minutes}'
  if [[ "$era" == legacy ]]; then
    grep -qx initialize "$wire"
  elif grep -qx initialize "$wire"; then
    printf '%s\n' 'Modern Inspector unexpectedly sent initialize' >&2
    exit 1
  fi
  for method in tools/list tools/call; do grep -qx "$method" "$wire"; done
  sort "$wire" | uniq -c
done
