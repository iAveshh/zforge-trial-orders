#!/usr/bin/env bash
# Type check, then the tests. Stops at the first failure with its exit code.
set -euo pipefail
cd "$(dirname "$0")/.."

npm run typecheck
npm test
.venv/bin/python -m pytest -q -p no:cacheprovider invoice-service
