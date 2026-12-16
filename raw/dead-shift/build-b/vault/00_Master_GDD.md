---
id: 00_Master_GDD
title: Master Game Design Document
type: design-spec
status: pre-implementation-lock
version: 0.1.0
updated: 2026-04-14
tags: [gdd, systems, vertical-slice, canon]
---

# [[00_Master_GDD]]

> **One-line pitch:** A deliberate, isometric survival-horror sandbox aboard a failing industrial vessel, where information is local, violence is loud, and an opponent's choice to restrain rather than kill can change the room.

## Project identity

| Axis | Specification |
|---|---|
| Format | Single-player, systemic survival-horror sandbox |
| View | Isometric 2.5D in M1/M2; renderer seam reserved for first-person raycast view later |
| Runtime target | One self-contained `index.html`, Canvas 2D + vanilla JavaScript, no build step or runtime libraries for the game |
| Simulation | Real time, fixed-step simulation, tactical pause, 1x / 2x / 4x speed |
| Primary foundation | 70% Project Zomboid: deliberate movement, needs, inventory, sound, visibility, slow combat, ship-first survival |
| Aesthetic and aim | 25% SIGNALIS: brutalist ship, CRT telemetry, rust and phosphor, focus-based aiming, biomechanical dread |
| Interaction flavor | 5% SS13: context-sensitive examination and tactile object/body interactions; never a top-down roleplay clone |
| M1/M2 population | Player plus 4-6 crew NPCs; data model and planner scale to 11 |

## Design north star

The ship is not a set of combat rooms. It is a working life-support system occupied by people who continue to repair, patrol, panic, hide, and communicate while the player is elsewhere. The player has incomplete, time-stamped knowledge. A sound is not a map marker; it is a clue. A remembered enemy position is a fading hypothesis, not a live target lock.

### Pillars

1. **Physical commitment.** Movement, aiming, grappling, carrying, and recovery take time. A bad choice creates exposure rather than a quick reset.
2. **Local information.** Vision is ray-tested and cone-limited. NPCs react to what they perceived or were told, never to hidden world state.
3. **Consequential violence.** Firearms are scarce and audible. The Rogue Unit is not balanced as a duel; containment, restraint, coordination, and ejection are viable answers.
4. **Ship-first life.** NPCs maintain the vessel and their needs before they orbit the player. Survival pressure comes from people plus failing systems.
5. **Legible dread.** The UI reports physical state in diegetic telemetry. Horror comes from state changes and evidence, not random visual noise.

### Aesthetic guardrails

| Use | Baseline |
|---|---|
| Deep structure / void | `#090c0d` to `#111617` |
| Cold instrument phosphor | `#a9c69b` |
| Warning amber | `#d3a05f` |
| Rust / injury accent | `#8f4034` |
| Readable neutral text | `#c6cabe` |

Ship geometry is blunt and functional: pressure doors, recessed panels, narrow sight breaks, exposed conduits, and worn labels. Telemetry feels printed or CRT-rendered and is placed in the interface as an instrument readout, not as floating promo copy. Keep the screen mostly dark; reserve saturated rust and phosphor for state changes that matter. Threat motion is heavy and biomechanical, with a readable silhouette before fine detail. Avoid glossy sci-fi gradients, decorative HUD badges, and ornamental clutter.

## The play loop

1. **Read:** inspect moodles, the last radio traffic, room conditions, visible people, and traces left behind.
2. **Interpret:** infer a threat from current sight, sound propagation, blood, open doors, and stale memory ghosts.
3. **Commit:** move, focus aim, investigate, repair, barricade, treat, grab, drag, or avoid.
4. **Resolve:** simulation systems update injury, pressure, fear, AI intent, and sound; witnesses react to evidence they actually received.
5. **Reassess:** revisit ship systems and decide whether to escape, restore the vessel, eject a threat, or continue the run.

## Roles and run setup

The pre-run screen offers two mutually exclusive roles:

- **Crewmember:** choose an occupation/loadout. The ship and crew remain the primary objective; the player can repair, survive, investigate, rescue, and fight.
- **The Rogue Unit:** control the towering biomechanical threat directly. Its unmasked silhouette is roughly 1.6x human height, with elongated jointed limbs, hard industrial plates, exposed service seams, and a single readable optic; it is never disguised. It is physically superior to one unprepared human, but it is observable, can be trapped or restrained, and does not receive omniscient crew locations.

Sandbox mutators are run data, not hard-coded branches:

```ts
type RunMode = "shift" | "endless";
type PlayerRole = "crew" | "rogue";

interface SandboxConfig {
  seed: number;
  role: PlayerRole;
  occupationId: string | null;       // Required when role === "crew".
  runMode: RunMode;
  shiftLengthSeconds: 1800;          // 30 simulated minutes; clock semantics are a Q&A lock.
  threatAggression: number;          // 0..1
  mutationRate: number;              // 0..1
  crewTraitSpread: number;           // 0..1
  resourceScarcity: number;          // 0..1; higher means fewer supplies.
  adaptiveHunter: boolean;           // M2 option; constrained to perceived evidence.
}
```

| Mutator | Meaning |
|---|---|
| Threat aggression | Biases the Rogue toward pursuit versus stalking/withdrawal; perception rules remain unchanged |
| Mutation/evolution rate | Sets the interval and strength of visible, bounded Rogue adaptations; never enables disguise in M1/M2 |
| Crew trait spread | Controls how strongly and how often personality traits appear across the seeded crew |
| Resource scarcity | Scales starting container supplies and replacement availability |
| Run mode | `shift` uses the 30-minute run clock; `endless` has no hard expiry |

The named end states are **Escape Pod**, **Airlock Ejection**, **Ship Restoration**, and **Continue Endless**. They are distinct outcomes, not interchangeable score screens. Exact role victory conditions and the 30-minute clock rule are held open in [[06_Milestones_Roadmap]] until the Q&A is answered.

| Outcome | Proposed trigger |
|---|---|
| Escape Pod | A living crew member boards and launches an available pod; the run records who escaped |
| Airlock Ejection | The designated target physically crosses the outer hatch during a valid cycle; exposure/ejection resolves before the outcome is recorded |
| Ship Restoration | Critical power, O2, and communications systems return above the restoration threshold and the crew confirms the result at the Bridge |
| Continue Endless | The player declines a terminal result or chooses to continue after a milestone outcome; world simulation remains active |

## Scope contract

### M1: Core foundation

- Compact ship with Bridge, Medbay, Engineering, Crew Quarters, Cargo, and Airlock; see [[05_Ship_Map_&_Tooling]].
- Crew vs. Rogue Unit role selection, at least four and at most six active crew, occupation/trait data, and a towering readable Rogue silhouette.
- Isometric movement, room/tile collision, strict vision cones, last-seen ghosts, acoustic propagation, inspection logs, inventory/container interaction, and moodles.
- SIGNALIS-style hold-to-focus aiming, scarce firearm prototype, slow melee, grab/throw/drag interaction model.
- Tactical pause and 1x/2x/4x controls; deterministic run seed.

### M2: Pursuit and reactive psychology

- Door barricading and physical door states; pursuit, evasion, body movement, airlock cycling/ejection loop.
- Crew threat-intent evaluation: hostility, uncertainty, restraint recognition, hesitation, begging, compliance, flight, and fortification.
- Optional adaptive-hunter behavior that operates on remembered/perceived evidence only.

### Explicitly not M1/M2

- Hidden-threat, disguise, doppelganger, or social-deduction rounds.
- Multiplayer, network authority, procedural multi-deck ship generation, or a full first-person renderer.
- Large weapon catalogue, crafting tree, deep surgery minigame, or unrestricted gore simulation.
- Crew pathing beyond the starter vessel or population above six in the playable slice.

## System ownership and data flow

The simulation is authoritative. Renderers, HUD, examination prose, and sound visualization consume snapshots/events; they do not mutate character truth. This separation is mandatory so the later first-person view can consume the same `WorldState` as the isometric renderer.

```text
Input -> Commands -> Fixed-step Simulation -> Events + WorldState -> Renderer / HUD / Logs
                               |                         |
                               +-> AI senses/actions     +-> Save snapshot
```

Canonical schemas and system seams live in [[01_Engine_&_Camera]]. Combat math belongs to [[02_PZ_Combat_&_Signalis_Aim]], GOAP and intent belong to [[03_AI_GOAP_&_Reactions]], and vitals/augmentation belong to [[04_Cybernetics_&_Moodles]].

## Cross-system invariants

- Pausing freezes world simulation, AI, projectile travel, timers, and status decay. UI and camera input may still update.
- All perception is generated from current sight, sound, or a time-stamped communication event; no AI system reads a hidden target coordinate as a sensing shortcut.
- A last-seen ghost is visual memory only. It cannot be aimed at, attacked, selected, or used as a current path target.
- A shot that misses still creates an acoustic event and can change the run.
- Restraint and sparing are first-class witnessed events, not cosmetic flavor. A crew member may change intent after seeing them.
- Corpses, restraints, dropped items, doors, pressure, and damage persist as world state and can be examined.
- Renderer changes cannot alter line of sight, collision, damage, or AI perception.

## Default values and open locks

| System | Baseline proposal | Status |
|---|---|---|
| Simulation tick | 20 Hz; render on `requestAnimationFrame` | Proposed implementation default |
| Isometric tile | 64 x 32 logical pixels | Proposed implementation default |
| Crew vision | 90-degree cone, 8 tiles, blocked by opaque cells/closed doors | Proposed implementation default |
| Memory ghost | 8 seconds, fading alpha, no interaction | Proposed implementation default |
| Human aim | 1.1 seconds to full focus before modifiers | Proposed implementation default |
| Rogue strength | 1.8x human baseline for grapple contests | Proposed implementation default |
| Airlock cycle | Interlocked, deliberate multi-step cycle | Exact pressure/ejection behavior in Q&A |
| Sync Drift | Derived from augmentation load and destabilizing conditions | Exact trigger/effect thresholds in Q&A |
| Intent bands | Four bands with evidence decay and witness scope | Exact thresholds in Q&A |

Proposals are implementation-ready defaults, not silently locked canon. The answers to the final Q&A supersede these values.

## Quality bar for a playable slice

- A new run starts without a network connection or build process.
- The player can identify where they are, what their body needs, and what they last saw without global omniscience.
- NPCs can complete ship-maintenance work without the player and can be interrupted by credible evidence.
- A crew player can survive, coordinate, and use the ship; a Rogue player can pursue, grapple, and be tactically opposed.
- At least one encounter can end through non-lethal restraint/ejection as well as lethal damage.
- The same entity and room state drives the isometric renderer, examination log, AI, and later camera adapter.

## Decision log

| Decision | Resolution |
|---|---|
| M1/M2 perspective | Isometric 2.5D; keep camera interface renderer-agnostic |
| Threat role | Directly playable, towering, not disguised |
| AI cap | 4-6 active NPCs in slice; architecture supports 11 |
| Deduction mode | Deferred to M3+ |
| Phase gate | This vault is Phase 1. Phase 2 begins only after the open Q&A decisions are answered. |