#!/usr/bin/env bash
# Re-extract the six original zips into raw/ exactly as recorded in
# brain/01_Sources/Archive_Manifest.md. The zips at the repo root stay untouched.
#
# Usage: tools/extract.sh [--force]
set -euo pipefail
cd "$(dirname "$0")/.."

FORCE="${1:-}"
extract() {
  local zip="$1" dest="$2"
  if [[ -d "$dest" && "$FORCE" != "--force" ]]; then
    echo "skip   $dest (exists; --force to redo)"
    return
  fi
  rm -rf "$dest"
  mkdir -p "$dest"
  unzip -qo "$zip" -d "$dest"
  echo "ok     $zip -> $dest"
}

extract "systemic-sci-fi-survival-design.zip"      "raw/dead-shift/build-a"   # no suffix -> has vault/07 + slamDoor/tackle/prone
extract "systemic-sci-fi-survival-design (1).zip"  "raw/dead-shift/build-b"   # (1)      -> has ENHANCEMENT_ROADMAP + giveItem/grief/affinity
extract "systemic-sci-fi-survival-game (1).zip"    "raw/hollow-vessel/m2.9"   # (1)      -> consolidated (M2.9), 10 vault docs
extract "systemic-sci-fi-survival-game.zip"        "raw/hollow-vessel/m3.0"   # no suffix-> consolidated (M3.0), 11 vault docs
extract "sci-fi-survival-game-architecture.zip"    "raw/3d-family/hull-09"    # VESSEL // HULL-09 (M3.5)   [excluded from unification]
extract "sci-fi-survival-game-architecture (1).zip" "raw/3d-family/vesper"    # Vesper: Rogue Protocol 0.11.1 [excluded from unification]

echo
echo "sha256 of source zips (must match brain/01_Sources/Archive_Manifest.md):"
sha256sum *.zip
