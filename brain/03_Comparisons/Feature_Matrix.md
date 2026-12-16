---
type: comparison
status: verified
updated: 2026-12-15
tags: [matrix, features, comparison]
---

# Feature Matrix — HV m3.0 vs Dead Shift A vs Dead Shift B (3D excluded)

> Legend: ✅ present in code · ⚠️ partial/variant · ❌ absent (grep 0 hits in that build's code). Counts are grep hits measured 2026-12-15. "DS-a / DS-b" = `raw/dead-shift/build-a|build-b`.

## Architecture & platform

| Feature | HV m3.0 | DS-a | DS-b |
|---|:---:|:---:|:---:|
| Language/stack | React 19 + Vite + **TS 5.9** | vanilla JS, 1 HTML | vanilla JS, 1 HTML |
| Source layout | modular `src/game/*.ts` (13 modules) | one 8.6k-line `index.html` | one 8.6k-line `index.html` |
| Build → single HTML | ✅ `vite-plugin-singlefile` → 889 kB `dist/index.html` | n/a (already single file) | n/a |
| Type-check gate | ✅ `tsc --noEmit` green | ❌ none | ❌ none |
| Automated tests | ✅ `tsx scripts/ai-regression.ts` (24 PASS) + `simtest.ts` (23 PASS then ⚠️ crash @620) | ✅ `#selftest` `runDeckChecks()` 19 checks (in-browser) | ✅ `#selftest` 17 checks (in-browser) |
| Deterministic RNG | ❌ 42 `Math.random()` | ✅ `mulberry32` + seed (`KESTREL-7741`) | ✅ `mulberry32` + seed |
| Mid-run save/restore | ❌ none | ✅ `snapshotRun/restoreWorld/SAVE_KEY` | ✅ same functions |
| Cross-run memory | ✅ run archive (20) + name-keyed relationships | ⚠️ memo + stats | ⚠️ memo + stats |
| In-game design vault | ✅ 11 md docs browsable in-app | ✅ 9 docs (folder only) | ✅ 8 docs + roadmap |
| Fixed 1/30 s sim | ✅ `FIXED_DT` | ✅ `SIM_DT` | ✅ `SIM_DT` |

## World & roles

| Feature | HV m3.0 | DS-a | DS-b |
|---|:---:|:---:|:---:|
| Map size | 30×20 ASCII | 46×32 tiles | 46×32 tiles |
| Rooms | 6 sealed | **19** defs + morgue | 19 + morgue |
| Doors / hatches | 13 | many w/ `doorOccupied` | same |
| Vents / crawlspace | 9 vent tiles, BFS, conceal 55% | ❌ (no vent-crawl mechanic; "vent" = airlock decompression) | ❌ |
| Crew roster | 12-name pool, 12 spawns, 11 HANDS | 6 named NPCs w/ bios/mates | 6 named NPCs w/ bios/mates |
| Player occupations | 4 crew + rogue | 4 (ENG/SEC/MED/CIV) + rogue | same (+ OPS roster entry) |
| Play as the rogue | ✅ `role:"rogue"` | ✅ | ✅ |
| Seeded runs | ❌ | ✅ `seed` UI (`btnSeed`, `seedIn`) | ✅ |
| Escape pod | ❌ | ✅ `pod` fixture + launch interlock | ✅ |
| Restoration objective | ✅ `restored` (ship systems) | ✅ `restore` / `crewRestored` | ✅ |
| Endings | 7 (`ALL_ENDINGS`) | **11** narrative endings | 11 |
| Shift clock 30 min | ❌ (no hard timer) | ✅ `SHIFT_LEN:1800` + `endless` option | ✅ |
| Endless / keep playing | ✅ `continueRun` | ✅ `endless` | ✅ |

## Combat & physicality

| Feature | HV m3.0 | DS-a | DS-b |
|---|:---:|:---:|:---:|
| Focus aim + wander | ✅ | ✅ `updateAim` | ✅ |
| Shove/grab/choke/throw/drag | ✅ | ✅ `cmdShoveOrChoke/cmdThrow/cmdDrag` | ✅ |
| Tackle | ❌ | ✅ `tryTackle` | ❌ |
| Prone / crouch-walk / walk-mode | ❌ | ✅ `toggleProne/toggleWalk` | ❌ |
| Quick weapon swap verb | ⚠️ `doSwapWeapon` (X) | ✅ `quickSwap` | ⚠️ `J/K` are vault/overclock |
| Vault over low furniture | ❌ | ❌ | ✅ `vaultOver` (`J`) |
| Overclock a node (cyberware) | ❌ | ❌ | ✅ `overclockNode` (`K`) |
| Stash a body in a container | ⚠️ morgue/tuckIn only | ⚠️ morgue | ✅ `stashBody` |
| Barricades 3-stage | ✅ | ✅ | ✅ |
| Surgery / harvest implants | ✅ | ✅ | ✅ |
| Splints / fractures | ✅ | ✅ | ✅ |
| Cyberware slots + sync drift | ✅ 5 items (`CYBERWARE`) | ✅ `cw_optic/servo/lung/dermal/reflex` | ✅ |
| Moodles | ✅ | ✅ | ✅ |
| Wall slam on throw | ✅ | ✅ | ✅ |

## AI & social

| Feature | HV m3.0 | DS-a | DS-b |
|---|:---:|:---:|:---:|
| Crew GOAP | ✅ `decideCrewWithDwell` | ✅ `goapSolve`/`planCrewGOAP` | ✅ |
| 4-rung hesitation ladder | ✅ | ✅ `intentBand`/`applyIntentCue` | ✅ |
| Memory ghosts, acoustics, radio relay | ✅ | ✅ | ✅ |
| Adaptive threat tactics | ✅ 5-tactic window | ✅ `adaptiveHunter`, director | ✅ |
| Rotating duty shifts (watch/mess/rest) | ✅ `SHIFT_PHASE_SECONDS=60` | ❌ (only `onDuty` flag) | ❌ |
| Watch-mate bonds/grief | ⚠️ mourning only | ✅ `mates[]`, `grief/vengeful/broken/morale` | ✅ `friendId/affinity/griefFloor` + `triggerGrief` |
| Item hand-off (give bandage/ammo) | ❌ | ❌ | ✅ `chooseGift/giveItem` |
| Claims blackboard | ❌ | ✅ `claimOwner/claimTask/releaseClaims` | ✅ `claimFree/clearClaims` |
| NPC scavenging | ❌ | ✅ `maybeCrewScavenge` | ⚠️ `scavenge` goal |
| Coordinated crew ejection of rogue | ✅ crew AI Contain branch (`ai.ts:447` → `state="eject"`, `goalId="airlock"`) | ✅ state machine `W.containment`, `beginCrewContainment` | ✅ GOAP `eject_rogue` |
| Flee door-slam | ❌ | ✅ `slamDoor` | ✅ inline `thruDoor` |
| Rogue stalking | ❌ | ✅ `e.stalking`, director phase `stalk` | ✅ `stalkT/stalkTargetId` |
| NPC line-of-fire discipline | ✅ vault tests | ✅ | ✅ `npcAimAndFire` |
| Doppelgänger mode | ❌ (roadmap M3.2) | ❌ | ❌ |

## What this table means for unification

1. **Neither Dead Shift fork alone is "the" Dead Shift** — union A ∪ B is the full 2D feature set. Two collisions need a decision: containment (A state machine vs B `eject_rogue` goal) and bonds (A `mates[]` vs B `friendId/affinity`). → [[Open_Questions]] Q2/Q4.
2. **HOLLOW VESSEL wins on engineering** (types, module boundaries, tests, gates, single-file build) and is missing the Dead Shift content layer (bigger map, saves, seeded runs, stance verbs, hand-off, bonds, scavenging, claims, vault/overclock/stash, pod, 11 endings, shift timer).
3. **Dead Shift wins on content/simulation breadth** and is missing HV's engineering + duty shifts + vents + 12-person roster scale.
4. So the unification is: **HV `src/game/*` as spine + port Dead Shift's content/systems as typed modules**, using DS's seeded RNG + snapshot save. → [[Unification_Plan]]

## Related

- [[HOLLOW_VESSEL]] · [[Dead_Shift]] · [[Deltas]]
