---
id: 09-perception-pursuit
title: Perception, Radio & Pursuit
type: architecture
status: implemented (M2.10)
milestone: 2
tags: [ai, memory, acoustics, pursuit, radio, rescue]
up: "[[03_AI_GOAP_&_Reactions]]"
links: ["[[01_Engine_&_Camera]]", "[[03_AI_GOAP_&_Reactions]]", "[[07_Persons_&_Models]]", "[[08_Overhaul_Audit]]"]
---

# 09 - Perception, Radio & Pursuit

## 1. One Rule for Knowing

NPC decisions use direct sight, a decaying visual snapshot, or a located acoustic report. They do not read the live position of an entity behind a wall. An action that needs physical contact (bandaging, carrying, or zip-tying) is allowed only once visual confirmation and range are restored.

`canSeePoint` uses the observer's view range, facing cone or 2.2-tile peripheral range, and bulkhead LOS. A downed observer's view range is halved **once**, not twice. Standing on a vent reduces detection range to 55%.

## 2. Positive and Negative Visual Evidence

On sight, `MemoryEntry` captures position, facing, pose, faction, and time. Away from sight, confidence decays at `dt / 14` for living targets and `0.45 * dt / 14` for corpses. Ghost silhouettes are just snapshots, never a live locator.

If the observer can see a remembered tile and the entity is now more than `0.65` tiles away, the memory is disproved and removed immediately. This applies to player and NPC ghosts. Unit 07 separately retains a **confirmed sighting** (`sweepOrigin`) to plan a room search after an old ghost is disproved.

## 3. Acoustic Evidence and Radio

`emitSound` writes a `HeardSignal` only inside the attenuated sound radius. Each sound gets a root `eventId`; direct listeners and radio listeners share it. Acoustic distance adds `1.1` for each intervening bulkhead tile, `0.85` for intact barricades, `0.22` for tall props, and `0.18` for vents. Sound does **not** create a visual memory ghost.

Crew prioritize an alarming gunshot/breach over a routine clatter. A sufficiently strong firsthand report relays once to ship radio. Recipients never relay it again or receive the same root event twice. Signals expire after 12 seconds; investigation walks to the **heard snapshot**, not the emitter's hidden live position.

A crew member radios Unit 07's position **once per sighting** (minimum 5 seconds between reports). If Unit 07 visibly stands down, the label becomes `RADIO:CONTACT CALM`; it prompts caution without adding hostile intent. A radio position already visible and empty is marked handled, not investigated.

## 4. Crew Decision Ladder

Immediate visual danger, carrying a casualty, medical triage, and critical maintenance outrank investigating sound. An investigator who actually sees the source switches to contextual threat evaluation instead of falsely announcing "no visual contact." A surgeon stabilizes a visible downed ally with bandages; other available crew can carry them to bed.

Rescue and aid targets are selected from visible casualties or a **fresh downed memory (<12s)**. If a body was moved, the rescuer checks the remembered location and gives up without magically tracking the new one. Security cannot aim or fire through walls; an armed colleague with a friendly-fire history is a hazard only when visible. Crew must visually verify Unit 07 before applying ties. Surgeons abandon a morgue haul and flee if Unit 07 enters sight within 5 tiles.

## 5. Unit 07's Search

Priority: visible living crew > fresh last-seen position > heard acoustic position > finite room sweep > patrol. Unit 07 follows a sound to its remembered origin for up to 12 seconds, even after the source moves away. On loss of sight, she sweeps up to three reachable room anchors for at most 9 seconds. A `sweepHandledAt` timestamp prevents restarting the same search forever; seeing someone again begins a new lead.

## 6. Regression Contract

`scripts/ai-regression.ts` verifies: negative visual evidence, contact radio, calm contact, visibly disproved reports, radio event deduplication, bulkhead attenuation, downed view distance, gun discipline, casualty memory, finite sweeps, sound-goal completion, finding a source, physical confirmation for containment, and surgeon danger response. Run alongside `scripts/simtest.ts` before a production build.

## 7. Future Hooks

- Sound distance is a sampled attenuation estimate, not a full acoustic portal graph. Modular ships may replace it with compartment-to-compartment propagation.
- Radio now depends on the relay mast (M2.10). Future jamming could add directional noise or false bearings; it must never alter visual perception.
- The sweep budget is deliberately finite. More aggressive adaptive modes may add new search routes, but never omniscient pursuit.

## 8. M2.10 - Comms Relay & Radio Range

- Bridge fixture **COMMS RELAY** at `(7,2)`. `ShipState.comms.hp` starts at `64`, maxes at `100`, and decays `0.035 × mutationRate / s`.
- **Above 60:** contact reports and one-hop relays reach the whole hull.
- **21–60 (degraded):** a report only reaches listeners within `12` tiles of the sender; one-hop relays stop.
- **20 or below (offline):** `reportContact` and `relaySignal` stop, `say()` downgrades RADIO log messages to LOCAL, and the player's crew quick-chat returns `[STATIC: ... ... ...]`. Local speech, barks, and PA still work.
- **Engineer GOAP duty:** with `comms.hp < 60`, an engineer takes a `work` goal with `goalId "comms"`, walks to the mast, channels for `3.6 s` at the engineer `1.75×` rate, then restores `100`.
- **Player repair:** `E` at the relay starts a repair channel (`1.25 s` engineer, `2.2 s` otherwise). `Examine` reports relay integrity and range state; the top-bar chip appears only at `<= 60%`, with a blinking `COMMS LOST` at `<= 20%`. The ship-system LED strip shows `COM`.
- **Regression coverage:** `scripts/ai-regression.ts` has `ENGINEER COMMS REPAIR`, `COMMS RELAY RADIO GATING`, and `PLAYER RADIO OFFLINE`.
