#!/usr/bin/env bash
# Starts the application like start.sh, for a try-out by the reviewer: with an admin of its own and one
# signed-in session for each role, printed below. Only for an empty database on this machine that is thrown
# away afterwards, because the password of the admin stands in the log.
set -euo pipefail
cd "$(dirname "$0")/.."

database_host="$(node -p "new URL(process.env.DATABASE_URL || process.env.ZFORGE_DB_URL).hostname")"
case "$database_host" in
  localhost | 127.0.0.1) ;;
  *)
    echo "start-review.sh is only for a database on this machine" >&2
    exit 1
    ;;
esac

export ADMIN_EMAIL=review-admin@example.com
ADMIN_PASSWORD="$(node -p "require('node:crypto').randomBytes(12).toString('hex')")"
export ADMIN_PASSWORD

pids=()
trap 'kill "${pids[@]}" 2>/dev/null || true; wait' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

bash scripts/start.sh &
pids+=($!)
(node scripts/review-sessions.mjs || echo "No try-out sessions: sign in is not possible in this run.") &
pids+=($!)

# The application ends first only when it failed.
wait "${pids[0]}"
