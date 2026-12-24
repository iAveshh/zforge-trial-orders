#!/usr/bin/env bash
# Installs the Node packages and a Python virtual environment for the tests.
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci
python3 -m venv .venv
.venv/bin/python -m pip install --quiet -r requirements-dev.txt
