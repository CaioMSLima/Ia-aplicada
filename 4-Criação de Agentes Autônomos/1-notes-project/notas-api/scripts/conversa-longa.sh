#!/usr/bin/env bash
set -euo pipefail

export CHAT_URL="${CHAT_URL-http://localhost:3000/chat}"
export CHAT_USER_ID="${CHAT_USER_ID-operador}"
export CHAT_TURNS="${CHAT_TURNS-10}"
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
helper="$script_dir/conversa-longa.mjs"
for required in node curl mktemp; do
  command -v "$required" >/dev/null 2>&1 || { printf 'Dependencia indisponivel: %s\n' "$required" >&2; exit 1; }
done
node "$helper" config
work="$(mktemp -d)"
cleanup() {
  rm -f -- "$work/request.json" "$work/response.json" "$work/result.txt"
  rmdir -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
conversation=""
for ((turn=1; turn<=CHAT_TURNS; turn++)); do
  node "$helper" request "$turn" "$conversation" > "$work/request.json"
  if ! curl --silent --fail --connect-timeout 5 --max-time 180 \
    --header 'Content-Type: application/json' --data-binary @- --url "$CHAT_URL" \
    < "$work/request.json" > "$work/response.json"; then
    printf 'Falha HTTP ou de conexao no turno %s.\n' "$turn" >&2
    exit 1
  fi
  node "$helper" response "$conversation" < "$work/response.json" > "$work/result.txt"
  read -r conversation prompt_tokens < "$work/result.txt"
  printf 'turno=%s promptTokens=%s\n' "$turn" "$prompt_tokens"
done
