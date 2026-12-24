#!/usr/bin/env bash
# Starts the invoice service and the application, and stops both together. Run `npm run build` first.
# PORT (3000) is the application, INVOICE_PORT (3100) the invoice service.
set -euo pipefail
cd "$(dirname "$0")/.."

export INVOICE_PORT="${INVOICE_PORT:-3100}"
pids=()
stop() {
  kill "${pids[@]}" 2>/dev/null || true
  wait
}
trap stop EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

python3 -B invoice-service/server.py &
pids+=($!)
node dist/server.js &
pids+=($!)

# When one of the two ends, the other is stopped as well.
while kill -0 "${pids[0]}" 2>/dev/null && kill -0 "${pids[1]}" 2>/dev/null; do
  sleep 1
done
exit 1
