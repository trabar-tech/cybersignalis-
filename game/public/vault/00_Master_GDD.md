---
id: 00-master-gdd
title: Master GDD — HOLLOW VESSEL
type: core
status: consolidated (M3.0)
milestone: 3
tags: [gdd, pillars, constraints, survival-horror, pz, signalis, ss13]
up: "[[06_Milestones_Roadmap]]"
links: ["[[01_Engine_&_Camera]]", "[[02_PZ_Combat_&_Signalis_Aim]]", "[[03_AI_GOAP_&_Reactions]]", "[[04_Cybernetics_&_Moodles]]", "[[05_Ship_Map_&_Tooling]]", "[[06_Milestones_Roadmap]]", "[[07_Persons_&_Models]]", "[[08_Overhaul_Audit]]", "[[09_Perception_&_Pursuit]]", "[[10_Eleven_Hands_&_Shifts]]"]
---

# 00 · Master GDD — HOLLOW VESSEL

> **Logline.** A salvage crew wakes aboard the derelict *Pale Horse* with a missing captain, degraded conduits, failing O₂ scrubbers, and a tall biomechanical Replika unit walking Cargo. It does not kill out of malice — it wants to be *understood*, or it wants out. You have one shift to contain it, earn a ceasefire, restore the vessel, or launch the shuttle.

## 1. Core Identity & Weighted DNA

| Weight | Touchstone | Systemic Contribution |
|---|---|---|
| **70%** | *Project Zomboid* | Grounded isometric locomotion, stamina, fatigue, encumbrance (`kg`), PZ wall cutaway, acoustic sound ripples, raycast vision cones + decaying last-seen memory ghosts, active moodle pills, channelled barricading & repairs, looting, scarce loud firearms, quick shove |
| **25%** | *SIGNALIS* | Stark industrial brutalism, CRT/analog telemetry, diegetic converging reticle, stress/sync aim wander, somber biomechanical dread, deliberate high-consequence pacing |
| **5%** | *Space Station 13* | Strictly forensic, LOS-honest `Examine` prose (wounds, implants, terminals, barricades, blood trails, drag streaks, ricochet scorches) + tactile body interactions (grab, choke, shove, throw, restrain, drag corpses, airlock eject). **Never** a top-down SS13 clone |

**Permanent Anti-Goals:** no twin-stick arcade shooting, no social deduction or disguise in M1/M2, no omniscient minimap or manifest leaks, no floating MMO quest arrows.

## 2. Design Pillars (Locked)

1. **Mass Before Spectacle.** Every strike, shove, grab, barricade, repair, and surgical extraction carries wind-up or channel time, stamina cost, noise radius, and physical aftermath.
2. **Sight Is Finite; Memory Decays.** Your raycasted vision cone and `2.2 m` wall-respecting peripheral halo define reality. Occluded crew and Unit 07 never leak live HP or coordinates — only acoustic ripples and decaying `14 s` silhouettes.
3. **Containment Over Annihilation.** Unit 07 outclasses any lone human in melee. Luring, trapping, zip-tie restraint, and hermetic airlock ejection (with exterior control panel & mag-seal) are the primary tactical answers.
4. **Ship-First Crew Ecology.** Crew NPCs execute ship maintenance (conduits, scrubbers, reactor, medical triage) via GOAP rather than orbiting the player.
5. **Readable Psychology.** NPCs evaluate **Threat Intent** continuously across a 4-rung ladder. Restraint breeds hesitation and compliance; brutality breeds panic, barricades, and desperate gunfire.

## 3. Locked Architectural Constraints

- **Platform:** Single-player PC (Keyboard + Mouse).
- **Camera:** Zoomable Isometric 2.5D primary anchor (`0.72×–1.48×`) with a clean `GameCamera` seam and toggleable **Experimental First-Person Visor (`Tab`)** (see [[01_Engine_&_Camera]]).
- **Simulation Clock:** Deterministic `1/30 s` fixed-timestep accumulator with inline Tactical Pause (`P`), `1× / 2× / 4×` time dilation (`[ ] \`), and brief impact hitstop (`32–35 ms`).
- **Playable Perspectives:** Four crew occupations (`Engineer`, `Surgeon`, `Security`, `Quartermaster`) OR direct control of `Unit 07` (`LSTR-07`).
- **Session Structure:** Supports tense shift runs and open-ended survival (*Keep Playing · Endless* after non-fatal endings, tracked via `triggeredEndings` so endings never loop) plus a persistent `localStorage` Shift Archive.
- **Live Sandbox Mutators:** Configurable on both the Title Screen (with presets `STANDARD`, `DREAD`, `MERCY`, `11 HANDS`, `LIT LAB`) and live inside the Shift Menu (`Esc`).

## 4. Consolidated Core Loop

```
WAKE IN QUARTERS (OR CARGO AS UNIT 07)
  └─► ASSESS     : Examine crew, corpses, terminals, blood trails; read Comms
  └─► STABILISE  : Loot lockers, channel repairs (C1–C4, O₂, RX, COM), seal hatches
  └─► ENCOUNTER  : Acoustic ripple / visual contact → evaluate Threat Intent
  └─► COMMIT     : Focus-aim, shove/grab/throw, scrap lure [Q], flee, or stand down [H]
  └─► AFTERMATH  : Dress bleed, haul bodies to Medbay (harvest/splice) or Airlock (eject)
  └─► RESOLVE    : Containment · Restored · Escape · Ceasefire · All Lost · Terminated · Death
                     └─► [NEW SHIFT] · [TITLE] · [KEEP PLAYING — ENDLESS]
```

## 5. Module & System Index

- Rendering, offscreen lighting, wall cutaway, ghosts & FP hook → [[01_Engine_&_Camera]]
- Aim-focus math, weapon swap, encumbrance, kinematic CQC & airlock → [[02_PZ_Combat_&_Signalis_Aim]]
- Crew GOAP, trait matrix, radio tones, 4-rung ladder & adaptive AI → [[03_AI_GOAP_&_Reactions]]
- Five moodles, 5 cyberware slots, surgical table & true sync drift → [[04_Cybernetics_&_Moodles]]
- Enclosed 30×20 *Pale Horse Mk.II* blueprint, vents & 10-rule validator → [[05_Ship_Map_&_Tooling]]
- Milestone 1–3 status, expansion hooks & open Q&A → [[06_Milestones_Roadmap]]
- Persons, 6-part wounds, models & Unit 07 care verbs → [[07_Persons_&_Models]]
- M2.8 overhaul audit & crew autonomy → [[08_Overhaul_Audit]]
- Evidence-driven perception, radio & comms relay → [[09_Perception_&_Pursuit]]
- Eleven hands, rotating duty shifts & adaptive sabotage → [[10_Eleven_Hands_&_Shifts]]
