---
type: game
status: verified
updated: 2026-12-15
tags: [dead-shift, single-file, vanilla-js, canvas2d, fork]
aliases: [DS, Dead Shift, Kestrel-9]
---

# Dead Shift // ISV Kestrel-9 — the single-file content-rich twin

> Two divergent forks exist under `raw/dead-shift/`: `build-a` and `build-b`. Neither is a superset of the other → take the union. See [[Lineage]], [[Deltas]].

## Identity

- **Title:** `Dead Shift // ISV Kestrel-9` — "A single-player, isometric survival horror sandbox aboard the salvage tender ISV Kestrel-9" (`<meta name="description">`).
- **Stack:** **one self-contained `index.html`** (build-a 467 kB / 8,677 lines; build-b 459 kB / 8,653 lines), vanilla JS `"use strict"` inline script (~7.5k lines) + CSS + inline SVG art. Optional Tailwind CDN `<script src=".../@tailwindcss/browser@4">` in build-a's `<template id="hostStyles">`. No framework, no build step, no npm.
- **Sim:** `SIM_DT: 1/30`, `MAX_STEPS: 12`, `SHIFT_LEN: 1800` (30-min shift), map `W:46 H:32` tiles, tile 64×32 iso (`CFG`, build-a:1435).
- **Seeded RNG:** `mulberry32` + `hashSeed` (build-a:1113-ish `function mulberry32/hashSeed`) with a `seed` in sandbox config (default `"KESTREL-7741"`, build-a:8111) → deterministic, and there is a **save/continue** flow.
- **In-game docs:** `vault/` (build-a: 00–07 + Design_QA; build-b: 00–06 + Design_QA) + `ENHANCEMENT_ROADMAP.md` (build-b). These are design docs, not code; the whole game is in `index.html`.

## World (both forks)

- **19 room/area defs** in `ROOM_DEFS` (build-a:1449): BRIDGE (B-01), CENTRAL SPINE (C-00), CREW QUARTERS (Q-01), MEDBAY (M-01), ENGINEERING (E-01), CARGO HOLD (G-01), AIRLOCK-07 (L-07), N/S/E/S trunks, SOUTH CROSSWAY, ENG/CARGO access, PORT/STBD MAINT, AFT DUCT, LOCK ANTECHAMBER, INNER SEAL; plus implicit MORGUE (x 39.5–43.5, y 9.5–14.5, `isMorgue`).
- **Crew roster:** `CREW_ROSTER` (build-a:1576) — 6 named NPCs with `full`, `serial`, `occ`, `mates`, `home`, `traits`, `implant`, `kit`, `look`, `bio`: VASQUEZ (ENG), OKAFOR (SEC), SORENSEN (MED), MBEKI (OPS), HADDAD (CIV), ITO (ENG). Player is one human occupation (ENG/SEC/MED/CIV) **or** the rogue **LSTR-R9** — then 5 NPC crew spawn; as rogue, 6 crew spawn (comment in `buildWorld`: "5 when playing crew so total=6, 6 when playing rogue").
- **Ship systems (nodes):** POWER CONDUIT (cond 0.35, decay 0.0009), O2 SCRUBBER (cond 0.52, decay 0.0028), radio/comms relay (`NODES` include `power`, `scrub`, `radio`); fixtures: `al_panel, bunk, conduit, console, cradle, crate, locker, mess, morgue, pod, radio, scrubber, slab, table`.
- **Endings (11 in `endGame` map, build-a):** crewRestored, pod, restore, ejectRogue, killRogue, crewDead, shiftLost, vesselCleared, shiftExpired, rogueDead, rogueEjectedSelf — with narrative sub-lines ("LOCK-07 snaps shut on silence…"). The shift is 30 minutes; escape pod + ship restoration + airlock ejection are the crew win routes.
- **Persistence:** `SAVE_KEY = "deadshift_k9_save_v2"` (build-a:1175); `snapshotRun` (3048) → `validSnapshot` (3075) → `restoreWorld` (3092) → `saveCheckpoint`/`loadCheckpoint` — a full mid-run JSON snapshot. A separate `deadshift_memo_v1` memo exists.

## Systems (shared by both forks)

Fixed-step sim; tile grid, 8-dir paths (`findPath`/`walkAlong`), `losClear`/`rayBlockDist`/`sightRange`/`canSee`, `updateVision`/`computePlayerVis`/`refreshVisibility`, `emitSound`/`hearSound`, `ambientChatter`, radio + journal; needs: `updateNeeds`, wounds by body part (`pickHitPart`, `addWound`, arm/leg/head trauma), `updateAim`/`rayShot`/`fireGun`/`tryReload`/`startMelee`/`resolveMelee`, grapple (`grabCandidate`/`tryGrab`/`cmdShoveOrChoke`), drag/throw, orders (`orderTarget`/`issueOrder`), `updatePlayer`, `simulate`; director (`updateDirector`, `menace/phase/roomHeat`), GOAP (`goapSolve` build-a:4609, `planCrewGOAP` build-a:4786), `updateCrewAI` (5073)/`updateRogueAI` (5435), `updateCombat`, `updateShip`; iso renderer (`drawDiamond`, `drawIsoBox`, `drawDeckLight`, `drawFloorTile`, `drawWall`, `drawDoor`, `drawFixture`, `drawEntity`, `drawRogue`, `drawGhost`, `renderMini`, `renderECG`, `updateHUD`, `renderDrawer`); audio (`tone/noise/play/tickAmbient`); `runDeckChecks` self-test (build-a:8253, `#selftest` hash/query → `runDeckChecks()` at 8672) with 19 (a) / 17 (b) `check()` cases.

## What differs between the forks (A vs B)

**build-a (verbs/stance/containment fork)** — adds: `quickSwap`, `toggleProne`, `toggleWalk`, `tryTackle` (build-a:3597–3640); `slamDoor` (3633); stance speed table (`WALK/SPRINT/CROUCH/AIM_WALK/DRAG_SPD`); crew containment **state machine** `W.containment` + `beginCrewContainment/stopCrewContainment/checkCrewContainment/runCrewContainment` (4963+); `claimOwner` (4690); `maybeCrewScavenge` (4754); watch-mate grief model via `mates[]`/`grief/vengeful/broken/morale` (roster at 1576, `triggerGrief`-equivalent inline in `killEntity`); 9 vault docs incl. `07_Social_Tactical_Overhaul.md`.

**build-b (social/hand-off/vault fork)** — adds: `friendId/affinity/griefFloor` pairing + `triggerGrief` (2795); `chooseGift`/`giveItem` item hand-off (4257, 4272); GOAP goal `eject_rogue` instead of the containment state machine (4952); `findVaultTarget`/`vaultOver` (3494, 3514 — bound to `J`), `overclockNode` (3533 — `K`), `stashBody` (3546 — hide a corpse in a locker/crate/morgue); `npcAimAndFire` (3623); flee door-slam inline via `thruDoor` (2121); `claimFree`/`clearClaims`; 8 vault docs + `ENHANCEMENT_ROADMAP.md`. **Lacks** the stance verbs (no `tryTackle/toggleProne/toggleWalk/quickSwap/slamDoor`).

## In-game self-test (`#selftest`)

build-a has 19 checks, including: spawn collision/pod, paused input & shift clock, door occlusion & memory expiry, supply ownership & protected keycard, crew repair & 4-step Medbay plan, save round-trip & seeded continuation, pod key/launch interlock/exit, restoration & endless continuation, lock obstruction & abort, rogue transfer through both hatches, human overhaul (anatomy, suits, ally triage, crewRead, 3D iso rig), directional locomotion/lean/prone/tackle/slam/weapon swap, crew blackboard/scavenging/fleeing door slam/Rogue stalking, crew containment drag→withdraw→seal→cycle→eject, containment ownership/save continuity/safe abort, unarmed engineer reserves & tool fetch, watchmates bonds/grief/vengeful/broken.
build-b has 17, including its own: directional movement 4 axes, "Vault, overclock, signal and stash verbs", "AI overhaul: guard overwatch, friendly-fire check, spare backoff & fair grouping", "Social AI: watch-mate grief, item hand-off and Rogue stalk", "Claims blackboard and cooperative eject plan".

## Related

- [[Game_DNA]] · [[HOLLOW_VESSEL]] · [[API_Map_Dead_Shift]] · [[Deltas]] · [[Lineage]]
