---
type: game
status: verified
updated: 2026-12-15
tags: [hollow-vessel, react, vite, typescript, modular, tested]
aliases: [HV, HOLLOW VESSEL]
---

# HOLLOW VESSEL (M3.0) — the modular, tested twin

> Spine candidate for the unification. Source: `raw/hollow-vessel/m3.0/`. Vault docs inside it: `public/vault/00..10_*.md` (11 docs, status up to `consolidated (M3.0)`).

## Identity

- **Title:** HOLLOW VESSEL — Systemic Survival Horror; ship **Pale Horse Mk.II** (30×20 tiles, 6 sealed rooms + vents + one hermetic Airlock); threat **Unit 07 / LSTR-07**.
- **Stack:** React 19.2 + Vite 7.3 + TypeScript 5.9 + Tailwind 4, bundled to a **single-file HTML** by `vite-plugin-singlefile` (build output ≈ 889 kB → `dist/index.html`). No runtime deps beyond React.
- **Scripts:** `dev`, `build`, `preview` (`package.json`). No test script — tests are run with `npx tsx`.
- **Total size:** ~15.7k lines TS/TSX in `src/` + `scripts/`.

## Module map (`src/game/` — strict acyclic, gameplay decoupled from React/Canvas)

| Module | Lines | Responsibility |
|---|---:|---|
| `types.ts` | 571 | All contracts: `Entity`, `Game`, `GameOptions`, `MemoryEntry`, `HeardSignal`, `EndingKind`, … |
| `catalog.ts` | 362 | Constants (`FIXED_DT=1/30`, `GHOST_LIFETIME=14`, `PERIPHERAL_RANGE=2.2`, `SHIFT_PHASE_SECONDS=60`), `CYBERWARE` (5), `ROLE_INFO`, `CREW_POOL` (12 names), `ALL_ENDINGS` (7), mutator presets, pure math |
| `ship.ts` | 808 | 30×20 ASCII hull → `ROOMS` (6), `DOORS` (13), `PROPS`, `VENTS` (9), `CREW_SPAWNS` (12), collision, BFS, 10-rule hull validator + JSON blueprint export/validate |
| `camera.ts` | 362 | `GameCamera` seam: iso↔world transforms, zoomable isometric, experimental first-person CRT visor (`Tab`) |
| `person.ts` | 229 | Name-keyed look/bio, 6-part wounds, splints, `woundMods`, bleeding, `describeWounds`/`describeLook` |
| `models.ts` | 601 | Procedural PZ-proportioned crew & Replika rigs (carry, kneel, rest, wounds, grapple) |
| `sim.ts` | 1089 | LOS/`canSeePoint`, acoustics (`emitSound`/`acousticDistance`), decals, SFX queue, combat, cover, morgue, relay |
| `social.ts` | 242 | Courage utility, rescue candidates, mourning, search, **rotating Alpha/Beta/Gamma duty shifts** |
| `ai.ts` | 1818 | Crew GOAP (`decideCrewWithDwell`/`actCrew`) + 4-rung psychology + Threat AI (`decideThreat`/`actThreat`) + 5-tactic adaptive window + `updateAdaptiveLearning` |
| `examine.ts` | 680 | LOS-honest SS13 forensic inspector (`examineReport`, `pickExamineTarget`, `contextPrompt`) |
| `engine.ts` | 2534 | `createGame`, `stepGame` (fixed-step accumulator, hitstop), all validated player actions (`doAttack`, `doGrab`, `doThrow`, `doEject`, `harvest`, `installCyber`, `toggleCameraMode`, `doSwapWeapon`, …), endings, relationships + run archive |
| `render.ts` | 1248 | `computeCamera`, `renderGame` (iso canvas, lighting, ghosts, moodles HUD state) |
| `audio.ts` | 224 | Procedural WebAudio: reactive reactor drone (gain/filter by tension), distance-attenuated SFX from `sfxQueue`, mute |

Components (`src/components/`): `GameCanvas.tsx` (394 — input map, RAF loop, `stepGame`), `Hud.tsx` (1168 — 12 HUD components), `Screens.tsx` (1355 — Title, VaultBrowser that parses `public/vault/*.md`, ExaminePanel, PauseMenu, EndingModal); `App.tsx` (270). `VaultBrowser` uses `import.meta.glob("../../public/vault/*.md")` so the in-game vault reads those markdown docs.

## Key systems (state of M3.0)

- **Player roles:** `RoleId = engineer | surgeon | security | quartermaster | rogue` (`types.ts:8`). Crew pool 12 names × 3 per role, 12 verified spawns → `11 HANDS` preset for 11 NPCs (`catalog.ts:173`).
- **Endings (7):** `containment, restored, escape, understood (CEASEFIRE), all_hands_lost, unit_terminated, death` (`catalog.ts:282`); non-fatal endings support "Keep Playing — Endless" via `continueRun`; `triggeredEndings` prevents loops.
- **Persistence:** `localStorage` keys `hollow_vessel_archive_v1` (max 20 run records) and `hollow_vessel_relationships_v1` (name-keyed trust/kills/shifts) — `engine.ts:168,2404`. **No mid-run save/restore** (no `snapshotRun`/`restoreWorld` anywhere in `src/`) → gap vs Dead Shift → [[Deltas]].
- **Perception:** `canSeePoint` (cone/facing or 2.2 peripheral, bulkhead LOS), memory ghosts decay `dt/14`, negative visual evidence removes a stale memory when observer sees the tile and target is >0.65 away; radio relays once to ship radio. See vault doc `09_Perception_&_Pursuit.md`.
- **Crew psychology:** hesitation ladder 4 rungs (COMPLY/PLEAD/FIGHT/SURVIVE), mourning, `tuckIn` care verbs (Unit 07), adaptive 3-slot tactic window with 5 tactics (`FAVOURED_SHELTER, BREACH_DOCTRINE, BALLISTIC_WEAVE, SIGNAL_CUTTER, LURE_SKEPTIC`), relay sabotage.
- **Duty shifts (M3.0):** every 60 s watch bell rotates `alpha/beta/gamma` through `WATCH/MESS/REST` (`social.ts`, doc `10_Eleven_Hands_&_Shifts.md`).
- **Not in HV (0 hits in `src/`):** prone/crouch-walk stance verbs, tackle, weapon-swap hotkey verb beyond `doSwapWeapon` (exists, bound to `X` in `GameCanvas.tsx:226`), give-item hand-off, friend/affinity pairing object, claims blackboard, NPC scavenging, doppelgänger mode (it is on the M3+ roadmap, `vault/06_Milestones_Roadmap.md:58`), seeded runs (only cosmetic `seed` in render), door-slam-on-flee (only `stalk` string).
- **RNG:** 42 direct `Math.random()` calls in `src/game/*.ts` (not seeded) → determinism risk vs Dead Shift's `mulberry32` seeded RNG.

## Gates (measured 2026-12-15, from a clean copy)

| Gate | Result |
|---|---|
| `npm ci` | ✅ exit 0 |
| `npx tsc --noEmit` | ✅ exit 0 |
| `npm run build` | ✅ `dist/index.html` 889.32 kB (gzip 437.38 kB) |
| `npx tsx scripts/ai-regression.ts` | ✅ exit 0 — 24 `: PASS` lines + "AI & SYSTEMS REGRESSIONS: ALL PASS" |
| `npx tsx scripts/simtest.ts` | ⚠️ 23 `: PASS` lines (+3 suite banners), then **crashes** at `scripts/simtest.ts:620` `ReferenceError: require is not defined in ES module scope` — 4 leftover `require()` calls at lines 620, 657, 899, 952. See [[Open_Questions]] Q1 |

## Related

- [[Game_DNA]] · [[Dead_Shift]] · [[API_Map_HOLLOW_VESSEL]] · [[Deltas]] · [[Test_Gates]]
