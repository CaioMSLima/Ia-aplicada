#!/usr/bin/env bash
set -euo pipefail

response=$(curl --silent --show-error -X POST http://localhost:9999/v1/auth/service-token \
  -H "Content-Type: application/json" \
  -d '{"username":"erickwendel","password":"123123","adminSuperSecret":"AM I THE BOSS?"}')

if command -v jq >/dev/null 2>&1; then
  SERVICE_TOKEN=$(printf '%s' "$response" | jq -r '.serviceToken // empty')
else
  SERVICE_TOKEN=$(python -c "import json,sys; print(json.loads(sys.stdin.read()).get('serviceToken',''))" <<< "$response")
fi

if [ -z "${SERVICE_TOKEN}" ]; then
  echo "Failed to get service token from localhost:9999" >&2
  exit 1
fi

if grep -q '^SERVICE_TOKEN=' .env 2>/dev/null; then
  sed -i.bak "s|^SERVICE_TOKEN=.*|SERVICE_TOKEN=${SERVICE_TOKEN}|" .env
  rm -f .env.bak
else
  printf 'SERVICE_TOKEN=%s\n' "$SERVICE_TOKEN" >> .env
fi
