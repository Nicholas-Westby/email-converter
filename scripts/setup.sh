#!/usr/bin/env bash
# Activate the in-repo hooks directory for this clone. Safe to run multiple
# times. `core.hooksPath` is local git config and does not travel with the
# clone, so every fresh checkout needs this (or an equivalent) one-time step.

set -euo pipefail

cd "$(dirname "$0")/.."
git config core.hooksPath .githooks
echo "hooks activated: $(git config core.hooksPath)"
