#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist/server dist/.openai
if [[ "${VERTICE_PORTABLE_BUILD:-0}" != "1" ]]; then cp .openai/hosting.json dist/.openai/hosting.json; else ffprobe -version >/dev/null; fi
cp -r drizzle dist/drizzle
node scripts/bundle.mjs
