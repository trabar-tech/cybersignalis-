---
type: api-map
status: verified
updated: 2026-12-15
tags: [api, hollow-vessel, reference]
---

# API Map — HOLLOW VESSEL (m3.0) `src/game/`

> Grep-verified exports. Line numbers from `raw/hollow-vessel/m3.0/`. **Check before naming any symbol.**

## `types.ts` (571 lines) — contracts

`Vec` (4), `CameraMode` (6: `"iso" | "fp"`), `Faction` (7: `"crew" | "threat"`), `RoleId` (8: `engineer|surgeon|security|quartermaster|rogue`), `WeaponId` (9), `CyberSlot` (10: `optic|spine|dermal|neural|limb`), `CyberId` (11), `RoomId` (18: `bridge|medbay|engineering|quarters|cargo|airlock|corridor`), `AIState` (27), `HesitationRung` (62: `PANIC|WARY|HESITATE|COMPLY`), `DutyWatch` (63: `alpha|beta|gamma`), `DutyPhase` (64: `watch|mess|rest`), … `GameOptions` (350: `role, npcCount, aggression, mutation, traitSpread, scarcity, darkness, adaptiveLearning`), `EndingKind` (367), `Game` (499).

## `catalog.ts` (362) — constants & tables

`FIXED_DT = 1/30` (15), `GHOST_LIFETIME = 14` (16), `EJECT_CYCLE = 3.5` (17), `LAUNCH_TIME = 8` (18), `ENTITY_RADIUS = 0.28` (19), `BARRICADE_MAX_HP = 60` (20), `BARRICADE_SPLINTER_HP = 30` (21), `PERIPHERAL_RANGE = 2.2` (22), `MAX_SPRINT_LOAD = 11.5` (23), `clamp` (26), `dist` (27), `rand` (28: **Math.random-based**), `CYBERWARE` (43), `ROLE_INFO` (~90), `SHIFT_PHASE_SECONDS = 60` (171), `CREW_POOL` (173: 12 names), `ALL_ENDINGS` (282: 7), `MUTATOR_PRESETS` (292).

## `ship.ts` (808) — world

`MAP_ROWS` (16: 30×20), `MAP_W` (39), `MAP_H` (40), `SHIP_MAP` (41), `ROOMS` (43: 6), `DOORS` (52: 13), `AIRLOCK_DOOR` (68), `AIRLOCK_PANEL_POS` (69), `AIRLOCK_STAND_POS` (70), `PROPS` (83), `CONDUIT_COORDS` (134), `AIRLOCK_TILES` (141), `CREW_SPAWNS` (150: 12), `THREAT_SPAWN` (165), `VENTS` (168: 9), plus `validateShip`, `exportBlueprintJson`, `validateBlueprintJson`, collision/BFS.

## `sim.ts` (1089) — shared queries

`RADIO_SHORT_THRESHOLD=60` (55), `RADIO_DEAD_THRESHOLD=20` (56), `RADIO_SHORT_RANGE=12` (57), `radioOnline` (59), `radioShipWide` (62), `radioReach` (66), `getPlayer` (72), `getThreat` (76), `isDragging` (80), `isHolding` (84), `encumbranceOf` (88), `canSprint` (106), … `canSeePoint`, `canSee`, `emitSound`, `acousticDistance`, `fireSidearm`, `tuckIn`, `storeInMorgue`, `startAirlockCycle`.

## `ai.ts` (1818)

`updateAdaptiveLearning` (204), `decideCrew` (275), `actCrew` (677), `decideThreat` (1262), `actThreat` (1509), `findCoverTile` (1695), `decideCrewWithDwell` (1737). Adaptive tactics: `FAVOURED_SHELTER, BREACH_DOCTRINE, BALLISTIC_WEAVE, SIGNAL_CUTTER, LURE_SKEPTIC`.

## `social.ts` (242) — duty shifts (M3.0)

`assignDutyWatch` (32), `currentWatchCycle` (36), `phaseForWatch` (40), `dutyPhaseOf` (46), `watchBellSummary` (55), `dutyBunkPos` (60), `dutyMessSeat` (67), `dutyStationRoom` (72), `alliesInSight` (79), `combatScore` (110), `carriedBy` (126), `RescueLead` (130), `casualtyLead`, `rescueCandidate`, `startCarryNPC`, `dropCarry`, `witnessReactions`, `missingAllyLead`.

## `examine.ts` (680)

`examineReport` (31), `examineAny` (283), `pickExamineTarget` (534), `contextPrompt` (568).

## `engine.ts` (2534) — actions + loop

`createGame` (261), `doAttack` (530), `doSwapWeapon` (573), `doStruggle` (597), `doShove` (613), `doGrab` (645), `setChoke` (691), `doThrow` (707), `doThrowLure` (725), `useBandage` (752), `useNeuro` (826), `useStim` (842), `startDrag`, `doCarry`, `doRestrain`, `abortAirlock`, `doEject` (968), `doInteract` (996), `toggleDoorBarricade`, `interactProp`, `doQuickChat`, `doGesture`, `toggleCameraMode` (1341), `setZoom`, `harvest` (1352), `installCyber` (1388), `uninstallCyber`, `continueRun`, `togglePause`, `setSpeed`, `loadRelationships`, `loadRunArchive`, `saveRunRecord`, `stepGame` (2514). Keys: `ARCHIVE_KEY = "hollow_vessel_archive_v1"` (168), `REL_KEY = "hollow_vessel_relationships_v1"` (2404).

## `camera.ts` (362) / `render.ts` (1248) / `models.ts` (601) / `person.ts` (229) / `audio.ts` (224)

- camera: `TILE_W=64` (8), `TILE_H=32` (9), `WALL_H=32` (10), `GameCamera` (12), `worldToScreen` (23), `screenToWorld` (30), `worldDirToIso` (43), `createIsoCamera` (52), `renderFirstPersonVisor`.
- render: `ViewState`, `computeCamera`, `renderGame`.
- models: `drawEntityModel`.
- person: `makeLook`, `makeBio`, `BODY_PARTS`, `inflictWound`, `woundMods`, `tickWounds`, `describeWounds`, `describeLook`.
- audio: `isMuted/setMuted/toggleMuted/initAudio/setTension/sfx/flushSfxQueue`.

## Components

`App.tsx` (270) — screens `title|game`, state wiring.
`GameCanvas.tsx` (394) — keys (WASD/arrows move, `X` → `doSwapWeapon` at line 226, `P` pause, `Tab` camera), RAF loop calls `stepGame`.
`Hud.tsx` (1168) — exports: `ActionBar, CommsPanel, CrewRoster, Minimap, ObjectivesPanel, ScreenEffects, TacticalPauseBanner, ThreatBadge, ThreatIndicator, ToastLayer, TopBar, VitalsPanel`.
`Screens.tsx` (1355) — `EndingModal, ExaminePanel, PauseMenu, TitleScreen, VaultBrowser` (reads `public/vault/*.md` via `import.meta.glob("../../public/vault/*.md")`, line 455).

## Test scripts

- `scripts/ai-regression.ts` (771) — 24 PASS + "AI & SYSTEMS REGRESSIONS: ALL PASS".
- `scripts/simtest.ts` (993) — suites: hull validator, barricade, threat AI breach, corpse & LOS-honest examine, weapon swap/dryfire, cyberware surgery, hermetic airlock & endless continue, live-trap ejection, bridge escape & no-loop, psychology ladder, care verbs, persons, vents, splint, neuro-suppressant, airlock seal, perfect break, compliance propagation, kindness memory, drag refusal, wife carry, mourning, cover search, dwell hysteresis, buddy system, Unit 07 mourning/escort, airlock crew interlock, threat room sweep, then ⚠️ `require()` crash at 620.

## Related

- [[HOLLOW_VESSEL]] · [[API_Map_Dead_Shift]]
