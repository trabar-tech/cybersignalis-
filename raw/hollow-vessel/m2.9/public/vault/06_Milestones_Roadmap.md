---
id: 06-roadmap
title: Milestones Roadmap & Consolidated Q&A
type: planning
status: consolidated (M2.11)
milestone: 2
tags: [roadmap, milestones, m1, m2, m25, m3, qa]
up: "[[00_Master_GDD]]"
links: ["[[00_Master_GDD]]", "[[01_Engine_&_Camera]]", "[[02_PZ_Combat_&_Signalis_Aim]]", "[[03_AI_GOAP_&_Reactions]]", "[[04_Cybernetics_&_Moodles]]", "[[05_Ship_Map_&_Tooling]]", "[[07_Persons_&_Models]]", "[[08_Overhaul_Audit]]", "[[09_Perception_&_Pursuit]]"]
---

# 06 · Milestones Roadmap & Consolidated Q&A

## Milestone 1 — The Small Ship & The Tall Rogue Unit ✅ COMPLETE

- [x] Enclosed `30×20` *Pale Horse Mk.II* (6 sealed rooms, 13 hatches, 1 hermetic Airlock) + 10-rule Hull Validator + JSON export
- [x] Modular `src/game/` architecture (`types`, `catalog`, `ship`, `camera`, `sim`, `ai`, `examine`, `engine`, `render`, `audio`, `person`, `models`)
- [x] Deterministic `1/30 s` loop, zoomable Isometric 2.5D, PZ wall cutaway, offscreen lighting canvas, raycast cone + peripheral halo, true-pose memory ghosts
- [x] Experimental First-Person CRT Visor (`Tab`) over the shared `GameCamera` seam
- [x] PZ locomotion (circle-vs-tile collision), stamina, fatigue, `kg` encumbrance, active moodle pills, acoustic ripples, forensic decals
- [x] SIGNALIS converging reticle, aim wander, raycasted ballistics (wall sparks/scorch, dryfire), weapon swap (`X`), melee cleave arcs, hitstop
- [x] Kinematic CQC: Shove, Grab (wall-safe), Choke, active Struggle, velocity-based Throw + Wall Slam, channelled Restrain/Repair/Barricade, Corpse Drag, Hermetic Airlock Eject + Abort
- [x] LOS-honest SS13 `Examine` (entities, corpses, props, hatches, decals; occluded subjects never leak live vitals)
- [x] Cyberware harvest → pouch → Medbay Surgical Table + Autoclave + Morgue salvage + true cumulative `syncBase + syncDrift`
- [x] Playable Crew (4 roles) + Rogue Unit, inline Tactical Pause (`P`), `1×/2×/4×`, mutator presets, live pause-menu mutators, persistent Shift Archive (`7` endings)

## Milestone 2 — Direct Threat, Pursuit & Reactive Psychology ✅ CORE COMPLETE

- [x] 3-stage Barricades (`INTACT 31–60` → `SPLINTERED 1–30` → `BREACHED`) with Threat bashing & `9 m` breach noise
- [x] Scrap Lure (`Q`) distraction, LOS-breaking enclosed loops, and **live-trap Airlock ejection** (mag-seals `D-AIRLOCK` from exterior panel)
- [x] 4-rung psychology ladder (`PANIC → WARY → HESITATE → COMPLY`) + diegetic speech barks + crew rally/order/hold-fire reactions
- [x] Threat tactical `RETREAT` (`hp < 50`) & low-aggression curiosity pause (`MERCY` preset)
- [x] Opt-in `Alien: Isolation` Adaptive Learning (`FAVOURED_SHELTER`, `BREACH_DOCTRINE`, `BALLISTIC_WEAVE`)

## Milestone 2.5 — Persons, Vents & Memory ✅ COMPLETE

- [x] **Maintenance vent network:** 9 crawlspace vents (`v`) — walkable bulkhead shortcuts that block sightlines and conceal occupants (`55%` detection range); Unit 07 flanks barricaded rooms through them
- [x] **Person overhaul:** deterministic appearance + bio per entity, 6-part body wounds (limp, aim/melee/grapple penalties), PZ body doll HUD, PZ-proportioned crew models + tall SIGNALIS Replika with kneel/carry poses
- [x] **Unit 07 care verbs:** Soothe (`H`), Tend (`B`), bridal Carry (`E`), Tuck In (bunk, `16 s` rest + heal); AI Unit 07 tucks unconscious crew in below `1.25×` aggression
- [x] **Fracture splints:** `Bandage + 1 Scrap` splints fractures (`0.30/s` heal, `30%` impairment weight)
- [x] **Neuro-Suppressant (`Y`):** Med Locker loot; `-25%` cumulative sync drift
- [x] **Airlock mag-seal integrity:** conscious unrestrained Unit 07 bashes the seal (`30` / `0.9 s`); stagger her with shoves to hold the cycle
- [x] **Perfect Break:** single deliberate final heave staggers the grabber (`1.6 s` lockout)
- [x] **Compliance propagation:** kills and breaches poison trust ship-wide over `RADIO`
- [x] **Adaptive rotation:** sliding window of 3 — a fresh tactic displaces the oldest adaptation
- [x] **Per-trait dialogue packs:** 9 trait-voiced bark sets
- [x] **Cross-shift crew memory:** `trust` / `kills` / `shifts` persist in `localStorage`; title screen shows **CREW REMEMBERS YOU**; `Examine` shows a crew dossier
- [x] **Kindness memory:** tucked-in crew keep a permanent `0.8` non-hostile floor
- [x] **Drag refusal:** merely downed crew can weakly refuse being hauled (`40%`, Unit 07 exempt)

## Milestone 3+ — Eleven Hands, Modular Hulls & Hidden Threat (Architected)

- [ ] Scale crew manifest to `11` NPCs with rotating sleep/watch/mess duty shifts
- [ ] JSON hull-module assembler consuming `exportBlueprintJson()` schema + `validateShipDetailed()`
- [ ] **Doppelgänger / Hidden-Threat Mode:** Forensic blood/sync-residue checks via `Examine`, falsified `[STATUS]` radio callouts

## Consolidated Q&A — Resolved for M2.5

1. **Conscious Airlock Escape →** Resolved: conscious unrestrained Unit 07 bashes the mag-seal (`60` HP, `30` per `0.9 s`). Restrain her first, or keep her staggered with shoves.
2. **Struggle Cadence →** Resolved: single deliberate final heave within `0.35 s` of crossing `80` (previous press `> 0.5 s` earlier) = **Perfect Break** stagger. Mashing never earns it.
3. **Compliance Fragility →** Resolved: kills (`+0.30`) and breaches (`+0.15`) propagate `hostileScore` ship-wide over `RADIO`; witnesses still take the larger local hit.
4. **Sync Stabilisers →** Resolved: **Neuro-Suppressant** (`Y`, Med Locker) cuts cumulative drift by `25%`.
5. **Adaptive Slot Rotation →** Resolved: sliding window of 3; a 4th tactic displaces the oldest adaptation with a telemetry announcement.
6. **Vent Network Access →** Resolved: vents are walkable for everyone, block sightlines, and conceal occupants (`55%` detection). Unit 07 flanks through them via BFS.

## Open Questions for M3

1. Should a tucked-in crewmember wake up permanently `HESITATE`-or-better toward Unit 07 (currently a `0.8` non-hostile floor)?
2. Should fractures require a splint **and** a later surgical reset, or is the scrap splint sufficient?
3. Should crew be able to refuse being **carried by Unit 07** (currently exempt), or is her strength absolute?
4. Should vents be barricadable with scrap, or remain permanent crawlspaces?
5. Should cross-shift grudges eventually make a crewmember pre-emptively barricade against the player (even as crew)?

## Milestone 2.8 — Crew Autonomy, Blame & Threat Persistence ✅ COMPLETE

- [x] **R1 Crew finish the shift:** arm shuttle + hold Bridge when player is out of action or threat contained; crew-wide launch countdown
- [x] **R2 Airlock crew interlock:** NPC cycles abort on a living crewmate in the chamber; player choice preserved
- [x] **R3 Surgeon harvest & morgue:** shared `storeInMorgue`, sticky delivery, walkable drawer navigation
- [x] **R4 Friendly-fire blame:** `crewDistrust` / `friendlyFire`, witness callouts, armed-hazard avoidance, Examine surfacing
- [x] **R5 Threat room sweep:** last-known-compartment sweep before patrol
- [x] **R6 Cover cache:** per-compartment 1.5 s shared cover search
- [x] Full audit + regression recorded in [[08_Overhaul_Audit]] (47 checks, 0 failures)

## Milestone 2.9 - Evidence-Driven Perception

- [x] Last-seen ghosts disappear when their old tile is visibly empty; downed vision is halved once.
- [x] Sound has a shared root event across direct hearing and one-hop radio reports; no duplicate alarms.
- [x] Crew transmit a verified, time-stamped visual sighting and distinguish calm from hostile Unit 07 posture.
- [x] Radio listeners investigate a stale snapshot and discard reports whose location is visibly empty.
- [x] Crew rescue, triage, containment, gunfire, and armed-colleague avoidance require direct sight or a fresh last-seen lead.
- [x] Unit 07 checks sound sources and completes each bounded room sweep only once before patrolling.
- [x] Deterministic headless regression suite in `scripts/ai-regression.ts`.

See [[09_Perception_&_Pursuit]] for the system contract.


## Milestone 2.10 - Comms Relay & Radio Range

- [x] `ShipState.comms.hp` (64 → decays → 0–100) and a new Bridge fixture `COMMS RELAY` at `(7,2)`.
- [x] Radio gates: whole hull above 60, short range (12 tiles) at 21–60, silent at 20 or below; relay hops need above 60.
- [x] `say()` demotes RADIO to LOCAL while offline; player crew quick-chat returns static.
- [x] Engineers repair the relay as a GOAP duty below 60; the player repairs it at the mast via `E`.
- [x] `Examine` reports relay integrity and range; HUD shows a warning chip (`COMMS LOST` below 20) and a `COM` LED.
- [x] Regression coverage: `ENGINEER COMMS REPAIR`, `COMMS RELAY RADIO GATING`, `PLAYER RADIO OFFLINE` in `scripts/ai-regression.ts`.


## Milestone 2.11 - Crew Watch/Rest Schedule

- [x] Fatigue accrues during wakefulness and repair work; `insomniac` halves it. At `>= 72` fatigue or duty-window expiry, crew take scheduled rest.
- [x] Six bunk/medbed slots use live reservations (`ship.bunkReservations`), exclusive across different workers, cleared on wake/death/ejection or invalid route.
- [x] Rest is bounded (`26–42 s`), recovers fatigue and stress, and transitions to `watch` at the Bridge before normal patrol.
- [x] Threats still wake sleepers; critical oxygen, rescue, containment, and hazards outrank rest.
- [x] HUD `OFF WATCH` moodle and `rest`/`watch` state labels.
- [x] `CREW REST & BUNK RESERVATION` and `BUNK RESERVATION EXCLUSIVITY` regressions pass with all earlier AI and system suites.
