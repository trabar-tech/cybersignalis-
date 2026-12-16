---
type: api-map
status: verified
updated: 2026-12-15
tags: [api, dead-shift, reference]
---

# API Map — Dead Shift (single-file HTML, fork A & B)

> One `index.html` per fork: CSS + inline SVG + one big `"use strict"` `<script>`. All functions are top-level in that script → grep the function name in the file. Line numbers below are `raw/dead-shift/build-a/index.html` unless marked **b**.

## Layout of the file

1. `<head>` — meta, description, CSS vars, `<template id="hostStyles">` (Tailwind CDN in A).
2. `<body>` — SVG sprite (`#ic-*`, `#kestrel`, `#visorPath`…), screens: setup/memo (`id="occupation"`, `"augment"`, `"seedIn"`), stage (`canvas#cv`), CRT/vignette overlays, HUD, drawer, pause, debrief (`DEBRIEF`), end.
3. `<script>` — runtime fault reporter; then utils & PRNG; game **build-a** ~lines 1100–8677.

## Constants & config (build-a)

- `SAVE_KEY="deadshift_k9_save_v2"` (1175).
- `CFG = { W:46, H:32, TW:64, TH:32, WALLH:38, SIM_DT:1/30, MAX_STEPS:12, SHIFT_LEN:1800, WALK:2.75, SPRINT:4.45, CROUCH:1.45, AIM_WALK:1.25, DRAG_SPD:1.4, ROGUE_WALK:3.1, ROGUE_SPRINT:4.75, ROGUE_CROUCH:1.75, … }` (1435).
- `ROOM_DEFS` (1449, 19 rooms/areas) — `{id, code, name, x, y, w, h, parent?, style, light}`.
- `CREW_ROSTER` (1576, 6 crew with `name/full/serial/occ/mates/x/y/home/traits/implant/kit/look/bio`), `PLAYER_LOOKS` (by occupation `ENG/SEC/MED/CIV/OPS`), `TRAIT_POOL=["brave","cowardly","clumsy","paranoid"]`.
- `sandboxDefaults` (8111): `seed:"KESTREL-7741", threatAggression:.6, mutationRate:.4, crewTraitSpread:.55, resourceScarcity:.35, adaptiveHunter:false`.
- Occupations UI options (line 1000): `ENG Engineer, SEC Security, MED Medic, CIV Civilian`; augments `cw_optic/cw_servo/cw_lung`; mode `shift` (30-min) / `endless`.

## Function index (build-a, in order; ~225 functions)

**Utils/PRNG/audio**: `angDiff, mulberry32, hashSeed, fmtTime, noise, clouds, paintPlanet, wear, tender, init, unlock, setMute, isMuted, noise, tone, play, tickAmbient`.

**World & queries**: `mkItem, buildWorld, P, RG, roomAtPos, isMorgue, roomName, roomEnv, doorAt, doorOccupied, equipOf, suitDef, invMass, carryCap, normalizeActorState, screenAxesToWorld, planLocomotion, perceptionPose, slewAngle, addJournal, logLine, appendTermDOM, rebuildTermDOM, escHtml, floatText, alertBanner, addDecal, addPart, burstParts, radio`.

**Navigation/perception**: `tileWalkable, pathCost, circleFree, moveEntity, findPath, walkAlong, losClear, rayBlockDist, sightRange, canSee, updateVision, computePlayerVis, refreshVisibility, tileVisible, playerPerceives, emitSound, hearSound, ambientChatter`.

**Ship systems**: `beginRestoration, beginCycle, updateShip, ejectEntity, releaseLinks`.

**Damage/needs**: `pickHitPart, damageEntity, killEntity, addWound, hasLegWound, hasLegFracture, hasArmWound, hasHeadTrauma, cyberDriftLoad, syncBand, updateNeeds`.

**Save**: `snapshotRun` (3048), `saveCheckpoint` (3066), `validSnapshot` (3075), `readCheckpoint`, `restoreWorld` (3092), `loadCheckpoint` (3119).

**Combat**: `gunDef, meleeDef, aimConeDeg, updateAim, rayShot, fireGun, tryReload, startMelee, resolveMelee, grappleStrength, grabCandidate, tryGrab, cmdShoveOrChoke, cmdThrow, cmdDrag, orderTarget, issueOrder`.

**Player verbs (fork-specific)**: `quickSwap` (3597, **a**), `toggleProne` (3609, **a**), `toggleWalk` (3615, **a**), `tryTackle` (3620, **a**), `slamDoor` (3633, **a**) · `findVaultTarget` (3494, **b**), `vaultOver` (3514, **b**), `overclockNode` (3533, **b**), `stashBody` (3546, **b**) · `chooseGift` (4257, **b**), `giveItem` (4272, **b**).

**Interaction/channels**: `updateCombat, nearestTarget, nearestDoor, startPlayerChannel, cancelChannel, updatePlayerChannel, useItem, dropItem, pickupItem, toggleDoor, airlockPress, toggleHide, openContainer, closeContainer, renderContItems, computePrompts, pickHover, examineTarget, showExamine, triggerQuickChat`.

**Endings**: `crewAlive, intentBand, crewRead, checkEnd, endGame` (map of 11 endings ~line 4537+), `applyIntentCue, computeIntentBand`.

**AI**: `goapSolve` (4609), `hasAltExit, pickHideSpot, nearestDoorBetween, claimOwner` (4690, **a**) / `claimFree` (4823, **b**), `claimTask, releaseClaims` (4701, **a**) / `clearClaims` (4825, **b**), `resupplyAllowed, maybeCrewReload, maybeCrewPickup, maybeCrewScavenge` (4754, **a**), `planCrewGOAP` (4786), `beginCrewContainment` (4963, **a**), `stopCrewContainment/checkCrewContainment/moveContainmentCrew/runCrewContainment` (**a**), `updateCrewAI` (5073), `finishCrewAction`, `updateDirector, pickRoguePatrol, updateRogueAI` (5435), `runDispose`, `triggerGrief` (2795, **b**), `npcAimAndFire` (3623, **b**).

**Render**: `resize, isoDir, screenToWorld, worldToScreen, chartStations, updateRoute, setWaypoint, routePixels, drawChart, openDeck, paintRoute, drawDiamond, drawIsoBox, glowAt, drawDeckLight, drawFloorTile, drawWall, drawDoor, drawFixture, drawItem, rigPoint, drawLimbSeg, drawProneHuman, drawWeaponIso, drawEntity, drawRogue, drawGhost, drawUnlitFixture, renderMini, renderECG, setMoodle, updateHUD, toggleDrawer, refreshDrawerIfOpen, renderDrawer, toggleQuickChat`.

**Input/loop/UI**: `clearInput, menuActive, canAct, setSpeed, togglePause, togglePauseMenu, handleGameKey, touchTools, pointStick, lookTouch, updatePlayer, simulate` (7838), `frame, enterSetup, enterRunUI, spawnable, reachableDeck, validateWorld, resolveSpawnOverlaps, startGame, showEnd, updateSetup, editSandbox, openSandbox, toggleAudio, showGuide, showMemo, setupConfig, runDeckChecks` (8253; invoked at 8672 when `#selftest` / `?selftest`).

## Fork B deltas (grep list)

`giveItem` (4272), `chooseGift` (4257), `triggerGrief` (2795), `findVaultTarget` (3494), `vaultOver` (3514, key `J` at 7748), `overclockNode` (3533, key `K` at 7749), `stashBody` (3546), `npcAimAndFire` (3623), `nearNodeFixture` (4254), `claimFree` (4823), `clearClaims` (4825), `signalPoint` (3561), `eject_rogue` goal (4952), `stalkT/stalkTargetId` (1714, 5535), `friendId/affinity/griefFloor`, `thruDoor` flee slam (2121). No `slamDoor/tryTackle/toggleProne/toggleWalk/quickSwap/maybeCrewScavenge/W.containment`.

## Related

- [[Dead_Shift]] · [[API_Map_HOLLOW_VESSEL]] · [[Deltas]]
