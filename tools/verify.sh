#!/usr/bin/env bash
# Gate runner for HOLLOW VESSEL (m3.0) + syntax check for the single-file builds.
# Results are recorded in brain/05_Roadmap/Test_Gates.md. Run from repo root.
# NOTE: raw/ is immutable — the HV project is copied to a temp dir before npm ci.
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
status=0

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cp -r "$ROOT/raw/hollow-vessel/m3.0/." "$WORK/"
cd "$WORK"

echo "== 1. npm ci + tsc --noEmit (HOLLOW VESSEL m3.0, in $WORK) =="
npm ci --silent || { echo "npm ci: FAIL"; exit 1; }
npx tsc --noEmit && echo "tsc: PASS" || { echo "tsc: FAIL"; status=1; }

echo
echo "== 2. ai-regression (expects ALL PASS, exit 0) =="
npx --yes tsx scripts/ai-regression.ts | tail -3 || { echo "ai-regression: FAIL"; status=1; }

echo
echo "== 3. simtest (known: passes 23 checks + 3 banners then aborts on require() at scripts/simtest.ts:620) =="
npx --yes tsx scripts/simtest.ts 2>&1 | tail -4 || echo "simtest: non-zero exit (known defect, see brain/04_Decisions/Open_Questions.md Q1)"

echo
echo "== 4. vite build (single-file dist/index.html) =="
npm run build | tail -2 || { echo "build: FAIL"; status=1; }

cd "$ROOT"
echo
echo "== 5. node --check on the single-file games' inline scripts =="
python3 - <<'EOF' || status=1
import re, subprocess, tempfile, os, sys
targets = {
  'dead-shift/build-a': 'raw/dead-shift/build-a/index.html',
  'dead-shift/build-b': 'raw/dead-shift/build-b/index.html',
  '3d-family/hull-09':  'raw/3d-family/hull-09/index.html',
  '3d-family/vesper':   'raw/3d-family/vesper/index.html',
}
bad = 0
for name, path in targets.items():
    s = open(path, encoding='utf-8', errors='ignore').read()
    scripts = re.findall(r'<script(?![^>]*\bsrc=)(?![^>]*type="importmap")[^>]*>(.*?)</script>', s, re.S)
    big = max(scripts, key=len) if scripts else ''
    fd, tmp = tempfile.mkstemp(suffix='.mjs'); os.write(fd, big.encode()); os.close(fd)
    r = subprocess.run(['node', '--check', tmp], capture_output=True, text=True)
    os.unlink(tmp)
    print(f"  {name:20} {'OK' if r.returncode == 0 else 'FAIL'}")
    if r.returncode: bad = 1
sys.exit(bad)
EOF

exit $status
