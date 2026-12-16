---
type: lineage
status: inferred-from-evidence
updated: 2026-12-15
tags: [lineage, history, forks, milestones]
---

# Lineage — how the builds relate

> Zip mtimes are all identical (packaged together); ordering below is inferred from **document content, milestone labels and test suites**, all cited. Where inference is shaky it is marked ❓.

## 1. Design vault → Dead Shift (2D, single-file HTML)

The original design docs (`raw/dead-shift/build-a/vault/00..06`, status `pre-implementation-lock` / `proposed`, version `0.1.0`, updated `2026-04-14`) describe the game that became **Dead Shift // ISV Kestrel-9**: one self-contained `index.html`, Canvas 2D, isometric 2.5D, fixed-step sim, 70% PZ / 25% SIGNALIS / 5% SS13.

`raw/dead-shift/build-a/vault/07_Social_Tactical_Overhaul.md` is the **Overhaul III** register (status `in-progress`, 17-item status board: items 1–6 "implemented this pass", 7 "Next", 8–17 "Queued").

`raw/dead-shift/build-b/ENHANCEMENT_ROADMAP.md` is the **post-overhaul build plan** (Milestones 1–5: social/tactical AI → Rogue-player depth → combat/physics → atmosphere/perf → consolidation). It is the doc-side continuation of the same effort.

## 2. The two Dead Shift forks (A vs B)

Both builds are ~8.6k-line single HTML files sharing ~207 function names. They are **siblings, not versions** — each carries a different subset of Overhaul III items:

| Overhaul III item | build-a | build-b |
|---|---|---|
| 1.2 claims blackboard | `claimOwner`/`claimTask`/`releaseClaims` (a:4690,4701) | `claimFree`/`clearClaims` (b:4823,4825) |
| 1.3 NPC scavenging | `maybeCrewScavenge` (a:4754) | (goal `scavenge` exists; no `maybeCrewScavenge` fn) |
| 1.4a door slam | `slamDoor` fn (a:3633) | inline `thruDoor` flee slam (b:2121) |
| 1.4b stalking | director phase `stalk` + `e.stalking` (a:5439) | `stalkT`/`stalkTargetId` stalk state (b:1714, 5535) |
| 1.5 friends/affinity | `mates[]` + `grief/vengeful/broken/morale` (a:1576, 2760s) | `friendId/affinity/griefFloor` (b) + `triggerGrief` (b:2795) |
| 1.5 item hand-off | ❌ | `chooseGift`/`giveItem` (b:4257,4272) |
| 1.1 crew eject plan | state machine `W.containment` + `beginCrewContainment` (a:4963) | GOAP goal `eject_rogue` (b:4952) |
| stance/verb pass | `tryTackle` (a:3620), `toggleProne` (a:3609), `toggleWalk` (a:3615), `quickSwap` (a:3597) | ❌ (b has `vaultOver` b:3514, `overclockNode` b:3533, `stashBody` b:3546) |
| self-test (`#selftest`) | 19 `check()` cases (a:8253) | 17 `check()` cases |

**Conclusion:** To get *all* of Dead Shift, you take the **union A ∪ B** (and resolve two competing implementations of the same idea: containment state machine vs `eject_rogue` goal, and `mates` vs `friendId/affinity`). Which fork is "canonical" is registered as [[Open_Questions]] Q2.

## 3. HOLLOW VESSEL (React + Vite + TS): m2.9 → m3.0

Same project, sequential milestones — its own docs say so:

- `raw/hollow-vessel/m2.9/public/vault/00_Master_GDD.md` → `status: consolidated (M2.9)`, 10 vault docs.
- `raw/hollow-vessel/m3.0/public/vault/00_Master_GDD.md` → `status: consolidated (M3.0)`, 11 vault docs; adds `10_Eleven_Hands_&_Shifts.md` (status `implemented (M3.0)`).
- m3.0's `ai-regression.ts` adds 6 M3.0 tests (`ELEVEN HANDS & UNIQUE IDENTITY`, `ROTATING DUTY SHIFTS`, `DEGRADED RELAY HOP & QUICK-CHAT RANGE`, `FIVE-TACTIC ADAPTIVE ROTATION & SABOTAGE`, `ROGUE RELAY SABOTAGE`, `M3.0 INTEGRITY & BLUEPRINT VALIDATOR`).
- ❓ m2.9's `ai-regression.ts` has two tests m3.0 does not list (`CREW REST & BUNK RESERVATION`, `BUNK RESERVATION EXCLUSIVITY`). m3.0 replaced rest logic with rotating duty shifts (`SHIFT_PHASE_SECONDS = 60`, `src/game/catalog.ts:171`) and `dutyBunkPos` — confirm parity before merging → [[Open_Questions]] Q3.
- 20 files differ between the two (e.g. `engine.ts` 77,724 → 78,942 B; `ai.ts` 59,127 → 61,667 B; `social.ts` 6,563 → 9,178 B; `Hud.tsx` 43,287 → 42,185 B shrinks).
- `scripts/simtest.ts` is **byte-identical** in both.

**Conclusion:** m3.0 is the spine. m2.9 is only needed for historical diffing.

## 4. Design-doc ancestry between Dead Shift and HOLLOW VESSEL

The two 2D games share more than theme — the Dead Shift design vault (April) is the conceptual ancestor of HOLLOW VESSEL's vault: same file names (`00_Master_GDD` … `06_Milestones_Roadmap`), same 70/25/5 DNA table, same 1/30 s clock, same pillars. HOLLOW VESSEL is the **rebuilt, typed, modular, tested** descendant of that design; Dead Shift is the **single-file, content-rich** sibling that kept going in vanilla JS with a bigger map, save system and social layer.

## 5. 3D family (excluded)

`hull-09` and `vesper` are two separate Three.js first-person prototypes (`three@0.160.0` via importmap vs `three@0.170.0` via dynamic import). They share the Replika/doppelgänger/vault vocabulary with the 2D games but differ in renderer, perspective, and control model. Excluded from unification per user decision → [[ThreeD_Family]].

## Related

- [[Archive_Manifest]] · [[Deltas]] · [[Feature_Matrix]]
