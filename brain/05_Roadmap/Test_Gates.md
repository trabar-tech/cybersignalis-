---
type: test-gates
status: measured
updated: 2026-12-15
tags: [tests, gates, verification, hollow-vessel]
---

# Test Gates — measured 2026-12-15 (not assumed)

> Runner: `tools/verify.sh`. Environment: Node v22.22.3, npm ci from `package-lock.json`. All runs against a clean copy of `raw/hollow-vessel/m3.0/`.

## HOLLOW VESSEL m3.0 (React/Vite/TS)

| Gate | Command | Result |
|---|---|---|
| Install | `npm ci` | ✅ exit 0 |
| Types | `npx tsc --noEmit` | ✅ exit 0 |
| Build | `npm run build` | ✅ `dist/index.html` **889.32 kB** (gzip 437.38 kB), 56 modules, built in 2.07 s |
| AI regression | `npx tsx scripts/ai-regression.ts` | ✅ exit 0 — 24 `: PASS` lines + `AI & SYSTEMS REGRESSIONS: ALL PASS` |
| Sim suites | `npx tsx scripts/simtest.ts` | ⚠️ exit 1 — 23 `: PASS` + 3 suite banners (`ALL 16 VERIFICATION SUITES PASSED`, `PERSON SYSTEM SUITES PASSED`, `M2.x…`), then **crash** `ReferenceError: require is not defined in ES module scope` at `scripts/simtest.ts:620`. Remaining `require()` at 620, 657, 899, 952. |

**ai-regression PASS list (24):** NEGATIVE VISUAL EVIDENCE · VERIFIED CONTACT RADIO · NON-HOSTILE CONTACT RADIO · DISPROVED RADIO CONTACT · RADIO EVENT DEDUPLICATION · BULKHEAD SOUND ATTENUATION · DOWNED VIEW RANGE · LINE-OF-FIRE DISCIPLINE · HONEST CASUALTY SEARCH · FINITE THREAT ROOM SWEEP · SOUND INVESTIGATION COMPLETION · INVESTIGATION FINDS SOURCE · PHYSICAL CONFIRMATION FOR CONTAINMENT · SURGEON RELEASES BODY UNDER THREAT · ENGINEER COMMS REPAIR · COMMS RELAY RADIO GATING · PLAYER RADIO OFFLINE · ELEVEN HANDS & UNIQUE IDENTITY · ROTATING DUTY SHIFTS · DEGRADED RELAY HOP & QUICK-CHAT RANGE · FIVE-TACTIC ADAPTIVE ROTATION & SABOTAGE · ROGUE RELAY SABOTAGE · M3.0 INTEGRITY & BLUEPRINT VALIDATOR · ELEVEN-HAND STRESS RUN.

**simtest PASS list before the crash (23):** hull validator, barricade channel & stages, threat AI barricade breach, corpse & LOS-honest examine, weapon swap & dryfire, cyberware surgery, hermetic airlock & endless continue, live-trap airlock ejection, bridge escape & no-loop, psychology ladder, Unit 07 care verbs, AI tuck-in, person system suites, vent crawlspace, splint, neuro-suppressant, airlock seal, perfect break, compliance propagation — plus the person/M2.5–M2.8 suite banners. Remaining tests after line 620 (adaptive rotation, kindness memory, drag refusal, M2.6 wife-carry/mourning, M2.7 cover/dwell/buddy/mourning/escort, M2.8 airlock interlock/room sweep) **not yet executed** because of the crash.

## Single-file builds (syntax only)

`node --check` on each file's largest inline `<script>`:

| Build | lines | syntax check |
|---|---:|---|
| `raw/dead-shift/build-a/index.html` | 8,677 | ✅ OK |
| `raw/dead-shift/build-b/index.html` | 8,653 | ✅ OK |
| `raw/3d-family/hull-09/index.html` | 11,129 | ✅ OK (excluded) |
| `raw/3d-family/vesper/index.html` | 5,148 | ✅ OK (excluded) |

Dead Shift's real gate is its in-browser self-test: open with `#selftest` (or `?selftest`) → `runDeckChecks()` runs 19 (build-a) / 17 (build-b) `check()` cases (e.g. "Save round trip and seeded continuation", "Crew containment: drag, withdraw, seal, cycle and eject", "Watchmates: bonds, grief propagation, vengeful and broken planning"). **Not executed here** (needs a browser) → [[Open_Questions]] Q1-adjacent: a headless check is optional; `build-a` self-test names are recorded in [[Dead_Shift]].

## Known m2.9 vs m3.0 test drift

m2.9 `ai-regression.ts` had 2 tests m3.0 doesn't list: `CREW REST & BUNK RESERVATION`, `BUNK RESERVATION EXCLUSIVITY`. → Q3.

## Related

- [[HOLLOW_VESSEL]] · [[Open_Questions]] · [[Unification_Plan]]
