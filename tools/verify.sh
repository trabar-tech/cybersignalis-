#!/usr/bin/env bash
# Gate runner for the unified working project (game/) + syntax check for the single-file builds.
# Results are recorded in brain/05_Roadmap/Test_Gates.md. Run from repo root.
# raw/ stays immutable: we only read it; game/ holds node_modules (gitignored).
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
status=0

cd "$ROOT/game"
[ -d node_modules ] || npm ci --silent

echo "== 1. typecheck (tsc --noEmit) =="
npm run --silent typecheck && echo "typecheck: PASS" || { echo "typecheck: FAIL"; status=1; }

echo
echo "== 2. ai-regression (expects ALL PASS, exit 0) =="
npm run --silent test:ai | tail -3 || { echo "ai-regression: FAIL"; status=1; }

echo
echo "== 3. simtest (expects exit 0, all suites) =="
npm run --silent test:sim > /tmp/hv-simtest.log 2>&1
if [ $? -eq 0 ] && grep -q "M2.8 SYSTEM SUITES PASSED" /tmp/hv-simtest.log; then
  echo "simtest: PASS ($(grep -c ': PASS' /tmp/hv-simtest.log) PASS lines, $(grep -c 'SUITES PASSED' /tmp/hv-simtest.log) suite banners)"
else
  echo "simtest: FAIL (tail below)"; tail -15 /tmp/hv-simtest.log; status=1
fi

echo
echo "== 4. deterministic-RNG & snapshot gates (scripts/determinism.test.ts) =="
if [ -f scripts/determinism.test.ts ]; then
  npm run --silent test:det || { echo "determinism/save tests: FAIL"; status=1; }
else
  echo "(not added yet)"
fi

echo
echo "== 5. vite build (single-file dist/index.html) =="
npm run --silent build | tail -2 || { echo "build: FAIL"; status=1; }

cd "$ROOT"
echo
echo "== 6. node --check on the single-file games' inline scripts (raw/, read-only) =="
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
