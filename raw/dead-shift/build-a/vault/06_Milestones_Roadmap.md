---
id: 06_Milestones_Roadmap
title: Milestones and Roadmap
type: production-plan
status: phase-1-vault
version: 0.1.0
updated: 2026-04-14
tags: [roadmap, milestones, acceptance, risks]
---

# [[06_Milestones_Roadmap]]

## Phase gate

This response defines the design vault only. Phase 2 implementation starts after the Design Q&A decisions are answered. The initial build target is the playable M1 + M2 vertical slice, not a throwaway M1 mockup that later discards its systems.

## Milestone 1: Core Foundation

### Deliverables

1. Pre-run role selection: Crewmember with occupation or Rogue Unit; sandbox mutators for aggression, mutation rate, trait spread, scarcity, and Shift/Endless mode.
2. Compact one-deck ship with connected Bridge, Medbay, Engineering, Crew Quarters, Cargo, and Airlock.
3. Isometric movement, walls/doors, interaction range, inventory/container access, examine log, and world-state/render separation.
4. Four to six crew NPCs with at least the six named traits and ship-first jobs: repair, scrubber service, patrol, treatment, rest, and local investigation.
5. Per-observer strict sight cones, raycast occlusion, time-limited memory ghosts, and acoustic propagation.
6. Moodles, encumbrance, fatigue/stamina, wound/bleed state, a few scarce firearms, SIGNALIS-style focus aim, basic melee, grab/throw/drag command paths.
7. Tactical pause and 1x/2x/4x speed; deterministic seed; local save/restart hooks.

### Acceptance tests

- With no input, a crew NPC can take a ship duty action and visibly change a ship-system condition.
- A wall or closed opaque door blocks sight. Leaving sight produces a fading, non-interactive ghost at the last observed position.
- A sound event is attenuated by distance and doors; a remote NPC does not receive a perfect location marker.
- Holding aim narrows the reticle over simulated time; movement, stress, fatigue, and Sync Drift widen it; an optic improves acquisition.
- A shot can miss, creates sound either way, consumes scarce ammunition, and obeys collision.
- A crew character can grab and move a target/body through collision-aware commands; dragging costs time and stamina.
- Pause freezes simulation. 2x/4x accelerate all world-time processes without changing render speed.
- Role and sandbox configuration alter the run initialization without changing renderer truth.

## Milestone 2: Pursuit and Reactive Psychology

### Deliverables

1. Door barricading with time, material, noise, integrity, and break/open states.
2. Full pursuit/evasion behaviors based on visual, acoustic, and remembered evidence.
3. Airlock controller, interlocked doors, pressure/cycle feedback, physical shove/throw/ejection loop, and explicit end-state evaluation.
4. Contextual threat intent and reactions: hesitation, uncertainty callouts, begging, compliance, defensive hold, hiding, flight, and renewed hostility after an attack.
5. Persistent body placement, body dragging, witness evidence, corpse/cyberware examination/harvest loop.
6. Optional adaptive-hunter toggle; it uses only perceived or reported facts and can be countered.

### Acceptance tests

- A barricaded door delays or redirects a pursuit and can be worked through/broken with visible time and noise.
- NPC intent changes after direct observation of a weapon being lowered, a spared witness, or non-lethal restraint; the same event has no effect on an unwitnessing NPC without a valid report.
- A later direct attack overrides the earlier restraint memory.
- A crew member can beg, hesitate, or comply without being forced into suicidal combat.
- A target can be physically moved into the airlock; hatch interlock and pressure state resolve the ejection.
- Adaptive mode does not reveal hidden player state or counter a tactic it never observed.

## Milestone 3+: Expansion

- Scale the planner and ship layout to 11 crew with duty rosters and more systemic inter-room resources.
- First-person raycast/3D camera adapter using the same world simulation, collision, visibility, and interaction commands.
- Hidden-Threat / Doppelganger social deduction mode, only after basic evidence, intent, and communication systems are proven.
- Additional ship decks, occupations, cyberware, injuries, alarms, maintenance failures, escape plans, and scenario mutators.
- More expressive sound occlusion and environmental hazards without replacing the simple, inspectable baseline model.

## Production order for Phase 2

1. Lock the seven Q&A decisions and encode defaults in `SandboxConfig`/constants.
2. Build the static map, coordinate transforms, Canvas renderer, camera, and input commands.
3. Add entity state, collision, doors, room graph, and deterministic fixed-step loop.
4. Add player movement, inventory, inspection, moodles, wounds, and basic ship-system simulation.
5. Add sight, memory, sound, radio, and GOAP crew with debug overlays.
6. Add aim/firing, CQC, dragging, and body persistence.
7. Add role setup and sandbox mutators; verify both roles.
8. Add M2 barricades, intent state machine, airlock, outcomes, and adaptive toggle.
9. Run acceptance checks at 1x/2x/4x, paused/resumed, both roles, and Shift/Endless modes; fix state leaks before adding content.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Single-file code becomes tangled | Keep named system boundaries and typed-shape comments; systems communicate via commands/events |
| Vision memory becomes accidental omniscience | Per-observer memory records; automated visibility and stale-target tests |
| GOAP causes NPC orbiting or indecision | Ship-first utility, cooldown/replan rules, visible debug goal/action, deterministic tie-breaks |
| Rogue strength makes one-on-one combat frustrating | Make traps, restraint, airlock, team coordination, and retreat useful; do not tune around duel parity |
| Aim becomes random-feeling | Show focus cone, separate cone from shot RNG, test stable conditions, seed combat RNG |
| Cyberpsychosis removes agency | Threshold effects are short, forecasted, recoverable, and never create targetable fake threats |
| Airlock becomes an instant-win button | Require physical setup, door sequence, timing, risk, noise, and clear override consequences |
| Feature scope exceeds a small prototype | Freeze M1/M2 acceptance list; defer social deduction and first person to M3+ |

## Release checklist for the vertical slice

- No network calls or build commands are required to start the game.
- Browser console has no uncaught exceptions over a full run and pause/resume cycle.
- Every listed action can be performed with keyboard/mouse and has a visible response.
- No NPC reads unseen entity locations; all intent changes have a witness/report source.
- End state and Endless continuation are reachable and are not triggered by a rendering artifact.
- Code remains in one `index.html`; no later milestone silently depends on a third-party library.