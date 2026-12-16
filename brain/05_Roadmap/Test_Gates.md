---
type: test-gates
status: measured
updated: 2026-12-16
tags: [tests, gates, verification, hollow-vessel]
---

# Test Gates — measured 2026-12-16 (not assumed)

> Runner: `tools/verify.sh` (run from repo root; operates on `game/`). Environment: Node v22.22.3. All runs against `game/` = working copy of `raw/hollow-vessel/m3.0/` (D7).

## Current gate status — `tools/verify.sh` exit 0 ✅

| # | Gate | Command (in `game/`) | Result |
|---|---|---|---|
| 1 | Types | `npm run typecheck` (`tsc --noEmit`) | ✅ exit 0 |
| 2 | AI regression | `npm run test:ai` | ✅ exit 0 — 24 `: PASS` + `AI & SYSTEMS REGRESSIONS: ALL PASS` |
| 3 | Sim suites | `npm run test:sim` | ✅ exit 0 — **55 `: PASS`**, 9 suite banners, ends `P2.3 NPC SCAVENGING SUITES PASSED` |
| 4 | Determinism & snapshot | `npm run test:det` (`tsx scripts/determinism.test.ts`) | ✅ exit 0 — 8/8 PASS (`DETERMINISM & SNAPSHOT SUITES PASSED`) |
| 5 | Build | `npm run build` | ✅ `dist/index.html` **905.25 kB** (gzip 442.22 kB), built in 1.75 s |
| 6 | Single-file syntax | `node --check` ×4 | ✅ OK (dead-shift A/B, 3d-family hull-09/vesper) |

## Phase 0 — what was fixed

- `game/scripts/simtest.ts` 4× `require()` (620, 657, 899, 952) → static imports. Before: crash `require is not defined` after 23 PASS. After: full **exit 0, 41 PASS**.
- `game/package.json` scripts: `typecheck` (`tsc --noEmit`), `test:ai`, `test:sim`, `test:det`, `test` (typecheck + ai + sim + det). `tsx` pinned `4.23.16` devDep.

**ai-regression PASS list (24):** NEGATIVE VISUAL EVIDENCE · VERIFIED CONTACT RADIO · NON-HOSTILE CONTACT RADIO · DISPROVED RADIO CONTACT · RADIO EVENT DEDUPLICATION · BULKHEAD SOUND ATTENUATION · DOWNED VIEW RANGE · LINE-OF-FIRE DISCIPLINE · HONEST CASUALTY SEARCH · FINITE THREAT ROOM SWEEP · SOUND INVESTIGATION COMPLETION · INVESTIGATION FINDS SOURCE · PHYSICAL CONFIRMATION FOR CONTAINMENT · SURGEON RELEASES BODY UNDER THREAT · ENGINEER COMMS REPAIR · COMMS RELAY RADIO GATING · PLAYER RADIO OFFLINE · ELEVEN HANDS & UNIQUE IDENTITY · ROTATING DUTY SHIFTS · DEGRADED RELAY HOP & QUICK-CHAT RANGE · FIVE-TACTIC ADAPTIVE ROTATION & SABOTAGE · ROGUE RELAY SABOTAGE · M3.0 INTEGRITY & BLUEPRINT VALIDATOR · ELEVEN-HAND STRESS RUN.

**simtest (41 PASS, now fully executed):** hull validator · barricade channel & stages · threat AI barricade breach · corpse & LOS-honest examine · weapon swap & dryfire · cyberware surgery · hermetic airlock & endless continue · live-trap airlock ejection · bridge escape & no-loop · psychology ladder · Unit 07 care verbs · AI tuck-in · person system suites · vent crawlspace · splint · neuro-suppressant · airlock seal · perfect break · compliance propagation · adaptive rotation · kindness memory · drag refusal · M2.6 wife-carry/mourning · M2.7 cover/dwell/buddy/mourning/escort · M2.8 airlock interlock/room sweep.

## Phase 1 — determinism & persistence

- `game/src/game/rng.ts` — FNV-1a `hashSeed` + `mulberry32` (ported from DS build-a ~1113), `createRng(seed)`, `DEFAULT_SEED = "PALE-HORSE-01"`.
- All 42 sim `Math.random()` → `g.rng`; cosmetic-only `Math.random` kept in audio/camera/render/examine jitter (documented).
- `game/src/game/save.ts` — snapshot under `hollow_vessel_save_v1` (separate from `hollow_vessel_archive_v1` / `hollow_vessel_relationships_v1`).
- `scripts/determinism.test.ts` PASS list (8): SAME SEED → IDENTICAL STATE AFTER 600 TICKS · DEFAULT SEED + DISTINCT SEEDS · RNG PRIMITIVES · SNAPSHOT → RESTORE → IDENTICAL STATE · SNAPSHOT IS JSON-SAFE · VALID SNAPSHOT REJECTS MALFORMED INPUT · SAVE/LOAD ROUND-TRIP UNDER hollow_vessel_save_v1 · LONG RUN (1500 TICKS) IS DETERMINISTIC (measured t=49.7s, ending=none).

## Single-file builds (syntax only)

| Build | lines | syntax check |
|---|---:|---|
| `raw/dead-shift/build-a/index.html` | 8,677 | ✅ OK |
| `raw/dead-shift/build-b/index.html` | 8,653 | ✅ OK |
| `raw/3d-family/hull-09/index.html` | 11,129 | ✅ OK (excluded) |
| `raw/3d-family/vesper/index.html` | 5,148 | ✅ OK (excluded) |

Dead Shift's real gate is its in-browser self-test (`#selftest` → `runDeckChecks()`, 19 cases build-a / 17 build-b). **Not executed here** (browser-only); optional headless check deferred.

## Known m2.9 vs m3.0 test drift (Q3 → deferred to Phase 2 parity pass)

m2.9 `ai-regression.ts` had 2 tests m3.0 doesn't list: `CREW REST & BUNK RESERVATION`, `BUNK RESERVATION EXCLUSIVITY`.

## Related

- [[HOLLOW_VESSEL]] · [[Unification_Plan]] · [[Decision_Log]] · [[Log]]

## Phase 2.1 — stance & weapon verbs (2026-12-16)

- Door state machine (`Game.doors`, `Door.open/openT/closeT/hp`), `updateDoors`, closed-hatch blocking for movement + sight (optional `doors` params keep old call sites valid), `findPath` still plans through closed hatches (auto-open on approach).
- Verbs: `doQuickSwap`/`doStowWeapon`/`doToggleProne`/`doToggleWalk`/`doTackle`/`doSlamDoor`/`doToggleDoor`/`doDoorAction` (keys J/K/Z/L/I/O). `stunT`/`downT` gate both AI and player; `speedOf` prone ×0.28 / walk ×0.64 / stun ×0.45.
- Stealth in `canSeePoint` (observer prone ×0.82; target prone ×0.5/×0.58); player footsteps audible at DS intensity floor 0.42; NPC "BOOTS" kept ambience-only (no AI drift).
- **simtest (47 PASS)** new P2.1 parity cases (DS selftests 8426–8458): PRONE STEALTH · TACKLE · DOOR SLAM · QUICK SWAP & STOW · STANCE SPEED · DOOR MACHINE. Zero drift on the 41 legacy asserts and all 24 ai-regression asserts.

## Phase 2.2 — claims blackboard (2026-12-16)

- `Game.claims` + `claimFree/claimTask/clearClaims` (sim.ts, build-b 4822–4825): TTL'd task reservations under `node:*` / `aid:*` / `door:*` / `scav:*` / `rogue:*`; released on death/ejection (`killEntity`) and on every `decideCrew` re-plan (DS-B 5083), re-registered at each adoption.
- **simtest (51 PASS)** new cases (DS-B selftest 8559–8574 parity): CLAIMS BLACKBOARD PRIMITIVES · CLAIMS COOPERATIVE CONTAINMENT · CLAIMS NODE REPAIR EXCLUSIVITY · CLAIMS CASUALTY EXCLUSIVITY. Zero drift on the 47 prior simtest asserts and all 24 ai-regression asserts (stress run t=28.8s).

**simtest (55 PASS)** new cases P2.3 (DS-B 8577–8583 + protected categories): SCAVENGE & PARTIAL LOOT · SCAVENGE EXCLUSIVITY · PROTECTED GEAR HOLDS · SECURITY SIDEARM SIGN-OUT. Stress run t=33.3s (behavior shifts allowed, outcome asserts hold).
