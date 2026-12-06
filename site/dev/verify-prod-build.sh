#!/usr/bin/env bash
# Proves that fixture mode cannot ship: builds a copy of the site with placeholder env values and greps the
# output for every marker string that only exists in the fixture code. Never runs `nuxt build` inside site/
# (that would disturb running dev servers). Usage: bash dev/verify-prod-build.sh
set -euo pipefail
src="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/edo/site"
# The site installs @edo/format from ../packages/format.
cp -r "$src/../packages" "$tmp/edo/packages"
rsync -a --exclude node_modules --exclude .nuxt --exclude .output --exclude .vercel --exclude .env --exclude '.env.*' "$src/" "$tmp/edo/site/"
cp "$src/.env.example" "$tmp/edo/site/.env.example"
cd "$tmp/edo/site"
ln -s "$src/node_modules" node_modules   # reuse the installed dependencies, read-only use
SUPABASE_URL=http://127.0.0.1:1 SUPABASE_KEY=sb_publishable_placeholder EDO_FIXTURE=1 bunx nuxt build >"$tmp/build.log" 2>&1 || { tail -40 "$tmp/build.log"; exit 1; }
markers=('__EDO_FIXTURE_MARKER__' 'EDO_FIXTURE' 'Fixture data' 'Pocket Router' 'sample@edo.test' 'fixture-model')
bad=0
for m in "${markers[@]}"; do
  if grep -rIl --exclude-dir=node_modules -F -- "$m" .output >/dev/null 2>&1; then echo "FOUND marker in production output: $m"; bad=1; fi
done
if [ "$bad" = 1 ]; then exit 1; fi
echo "OK: none of ${#markers[@]} fixture markers appear in the production build output ($(find .output -type f | wc -l) files checked)"
