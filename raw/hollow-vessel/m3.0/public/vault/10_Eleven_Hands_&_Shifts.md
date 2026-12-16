---
id: 10-eleven-hands-shifts
title: Eleven Hands, Duty Shifts & Adaptive Sabotage
type: mechanics
status: implemented (M3.0)
milestone: 3
tags: [m3, crew, schedules, shifts, sabotage, adaptive-learning, tooling]
up: "[[06_Milestones_Roadmap]]"
links: ["[[00_Master_GDD]]", "[[03_AI_GOAP_&_Reactions]]", "[[05_Ship_Map_&_Tooling]]", "[[07_Persons_&_Models]]", "[[09_Perception_&_Pursuit]]"]
---

# 10 · Eleven Hands, Duty Shifts & Adaptive Sabotage

## 1. Eleven-Hand Manifest (`3–11` NPCs)

The crew pool in `src/game/catalog.ts` now holds **12 distinct crewmembers** (3 per occupation: Engineer, Surgeon, Security, Quartermaster), paired with **12 unobstructed spawn tiles** in `src/game/ship.ts` (verified by `R9_SPAWNS`). Filtering out the player's own name when playing crew still leaves 11 unique NPCs with unique callsigns, deterministic appearances, and persistent bios.

- **Name-keyed identity:** `makeLook` and `makeBio` hash `entity.name` rather than `entity.id`, so a returning crewmember keeps the same face, hair, age, and origin across shifts (matching `hollow_vessel_relationships_v1`).
- **New preset:** `11 HANDS` (`npcCount: 11`, `aggression: 1.1`, `mutation: 1.1`, `traitSpread: 1.3`, `scarcity: 1.1`).

## 2. Rotating Duty Shifts (`src/game/social.ts`)

Every spawned crew NPC is assigned to watch group `alpha` (`[A]`), `beta` (`[B]`), or `gamma` (`[C]`). Every `60 s` (`SHIFT_PHASE_SECONDS`), the ship's watch bell chimes over PA and rotates each group through three phases:

| Cycle mod 3 | Alpha `[A]` | Beta `[B]` | Gamma `[C]` |
|---|---|---|---|
| `0` | `WATCH` | `MESS` | `REST` |
| `1` | `MESS` | `REST` | `WATCH` |
| `2` | `REST` | `WATCH` | `MESS` |

- **`WATCH` (`patrol`):** Crew circulate through role-weighted duty stations (`engineer` → Engineering/Bridge/Cargo; `surgeon` → Medbay/Quarters/Bridge; `security` → Bridge/Cargo/Corridor/Medbay; `quartermaster` → Cargo/Quarters/Engineering).
- **`MESS` (`mess`):** Crew walk to one of four seats around the Quarters mess table `(25, 17)`, face the table, recover `-2.5 stress/s` and `-1.5 fatigue/s`, and share occasional quiet local chatter.
- **`REST` (`rest`):** Crew walk to an assigned Quarters bunk (`bunk-1..4`), lie down under a blanket (`z z`), and recover `-6 fatigue/s`, `-3 stress/s`, `-0.4 syncDrift/s`, and `+0.5 HP/s` (when not bleeding).
- **Overrides & safety:**
  - `insomniac` crew skip `REST` and stay on `WATCH`.
  - Rattled crew (`stress > 65`) cannot sleep and stay on `WATCH`.
  - Exhausted non-insomniacs (`fatigue > 72`) seek `REST` regardless of watch cycle.
  - If Unit 07 is known to be inside Quarters, crew skip `MESS`/`REST` and stay on `WATCH`.
  - Duty shifts sit at the **bottom** of the GOAP ladder: any visual threat, rescue, triage, critical repair, sound investigation, rally, or loyal-buddy follow overrides them immediately.

## 3. Comms Relay Sabotage & Five-Tactic Adaptive Window

Unit 07 can now **sever the Bridge `COMMS RELAY` `(7, 2)`**:
- **Player Unit 07:** Press `E` at the mast (`1.1 s` sabotage channel, `-45 HP`) or claw-strike it directly (`-36 HP`). Sparks, a `scorch` decal, and a `7.5 m` `RELAY SABOTAGE` sound wave fire; witnesses register `+0.25` hostility.
- **Five `LearnedAdaptation` tactics (sliding window of 3):**

| Adaptation | Trigger | Effect |
|---|---|---|
| `FAVOURED_SHELTER` | Observed/remembered crew `roomHeat > 42` *(no wall-hack heat)* | Biases patrols toward that compartment |
| `BREACH_DOCTRINE` | `barricadesSmashed >= 2` | `×0.72` barricade-bash cooldown |
| `BALLISTIC_WEAVE` | `shotsEndured >= 2` | Lateral sine-weave while hunting |
| `SIGNAL_CUTTER` | `radioReports >= 3` (hostile contact calls) | When idle & `aggression >= 0.8`, stalks to Bridge and claws `COMMS RELAY` down to `<= 20%` (`sabotage` state) |
| `LURE_SKEPTIC` | `luresChased >= 2` | Ignores thrown `SCRAP LURE` sounds until rotated out |

Counters reset on unlock (and stay zeroed while active), so the 3-slot sliding window only evicts the oldest tactic when the crew genuinely shifts to a new tactic — never thrashing between ticks.

## 4. Blueprint JSON Validator (`src/game/ship.ts`)

`exportBlueprintJson()` now includes `vents`, and `validateBlueprintJson(raw)` checks candidate hull JSON (dimensions `8..64`, row lengths, sealed `#` perimeter, single connected walkable component, `+` hatch parity against `doors`, and non-empty `rooms`). Exposed directly inside **Vault → Hull Validator** with `LOAD CURRENT` and `VALIDATE JSON`.

## 5. M3.0 Integrity & Polish Fixes

- Removed duplicated JSX/type blocks left by earlier patching (`CREW REMEMBERS YOU`, `Y` key row, `AIRLOCK MAG-SEAL` bar, `Relationship` interface, `rememberedKindness` line in Examine).
- Moved `storeInMorgue` to `src/game/sim.ts` (breaking the `ai.ts → engine.ts` circular import) and added `inMorgue` so the manifest and Examine show `MORGUE` instead of `EJECTED`.
- Fixed `tuckIn` so only Unit 07's own care sets `rememberedKindness`.
- Fixed `speedOf` double-multiplying drag and carry penalties (`0.8×` crew carry, `0.9×` Unit 07 carry, `0.62×` crew drag), and cleared `carried` on every release/drop path.
- Fixed `useBandage` so an unsplinted fracture with `0` scrap no longer blocks dressing active bleeding.
- Fixed `relaySignal` to require `radioShipWide` (`> 60%`), gated `doQuickChat` crew effects by `radioReach`, and made the top-bar `COMMS` chip appear only at `<= 60%` (blinking `COMMS LOST` at `<= 20%`).
- Surfaced friendly-fire blame (`Drawn on colleagues`) and duty watch in `Examine`, added `CARRY IN ARMS` / `TEND WOUNDS` / `SABOTAGE` actions and context prompts, rendered crew wife-carries directly in the carrier's arms, and added the `80%` Perfect Break marker on the grapple bar.
