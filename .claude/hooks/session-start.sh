#!/bin/bash
# Sessions Claude Code cloud : installe les dépendances pour que lint, typecheck,
# test et test:e2e soient utilisables dès le départ. Chromium et Playwright sont
# préinstallés dans ces conteneurs (@playwright/test est figé sur leur version).
set -euo pipefail

if [[ "${CLAUDE_CODE_REMOTE:-}" != "true" ]]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"

# ne réinstalle que si le script, le manifeste ou le lockfile a changé
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  pnpm install --frozen-lockfile
  sha256sum .claude/hooks/session-start.sh package.json pnpm-lock.yaml > "$hashes"
fi
