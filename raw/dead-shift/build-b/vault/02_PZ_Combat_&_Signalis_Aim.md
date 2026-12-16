---
id: 02_PZ_Combat_&_Signalis_Aim
title: Physical Combat and Deliberate Aiming
type: system-design
status: proposed
version: 0.1.0
updated: 2026-04-14
tags: [combat, aim, cqc, weapons, physics]
---

# [[02_PZ_Combat_&_Signalis_Aim]]

## Combat intent

Combat should feel heavy, readable, and costly. There is no twitch-dodge loop, no endless ammunition, and no guarantee that the strongest weapon is the safest solution. An attack has a wind-up, a commitment window, and recovery. A miss or a struggle is still an event that nearby actors can hear.

The baseline controls in this document are proposals for the Q&A, not locked input canon. The simulation commands remain independent of physical key mapping.

## Proposed input vocabulary

| Action | Proposed input | Simulation command |
|---|---|---|
| Move | WASD | `MoveVector` |
| Aim/focus | Hold RMB | `BeginAim` / `EndAim` |
| Fire / commit strike | LMB | `FireWeapon` or `MeleeAttack` |
| Context action / loot / door | E | `Interact(targetId)` |
| Grab / release | Q | `GrabTarget(targetId)` / `ReleaseTarget` |
| Pin or choke | F while holding | `ApplyHold(kind)` |
| Drag body | G while adjacent | `BeginDrag(targetId)` |
| Shove / throw | R while holding | `ShoveTarget` / `ThrowTarget(direction)` |
| Tactical pause | Space | `TogglePause` |

Context prompts expose valid actions and illegal states. The game must not require simultaneous key chords for a basic interaction. Final controls are asked in the Design Q&A.

## Aim and focus model

Holding aim increases `focus` over simulated time. Movement, stress, fatigue, and Sync Drift widen the uncertainty cone. An optic/targeting implant increases focus acquisition and reduces instability. Aiming does not freeze the world.

Normalized values: `focus`, `stress`, `fatigue`, `syncDrift` are 0..1; `moving` is 0 or 1 for the baseline model; `opticLevel` is 0..1.

```text
focusRate = max(0.35, 1 / aimLockSeconds
                     * (1 + 0.65 * opticLevel)
                     * (1 - 0.35 * stress)
                     * (1 - 0.30 * fatigue))
focus(t + dt) = min(1, focus(t) + focusRate * dt)

coneDeg = clamp(3.5
                + 15 * (1 - focus)
                + 10 * stress
                + 7 * fatigue
                + 8 * moving
                + 10 * syncDrift
                - 5 * opticLevel,
                3.5, 42)
```

Proposed unmodified lock time is 1.1 seconds. Starting or continuing movement adds sway; stopping does not instantly remove the movement penalty. Focus decays at 1.5x its acquisition rate after aim is released, with a short visual reticle settle. This discourages feathering the button while keeping repositioning possible.

### Shot resolution

The cone is an uncertainty envelope, not an auto-hit region. When firing, select a deterministic combat RNG angle uniformly in `[-coneDeg/2, +coneDeg/2]` around the aim bearing; raycast that shot through collision and actors. Target angular width, weapon condition, range, and cover affect the result. A target outside the cone is not hit. A target inside it can still be missed.

```text
rangeFactor = clamp(1 - max(0, rangeTiles - idealRange) / maxRange, 0.15, 1)
conditionFactor = 0.55 + 0.45 * weaponCondition
focusFactor = 0.45 + 0.55 * focus
hitQuality = focusFactor * rangeFactor * conditionFactor * coverFactor
```

`hitQuality` modifies damage location/penetration after a ray intersects a character; it does not create a hit through walls. Fire while moving widens the cone and adds an audible handling cue. Heavy weapons recover more slowly. Aim cyberware reduces cone and lock time but contributes to Sync Drift as defined in [[04_Cybernetics_&_Moodles]].

## Weapon model and scarcity

```ts
interface WeaponState {
  id: string;
  archetype: "service_pistol" | "flare_tool" | "improvised_melee";
  ammo: number;
  magazineCapacity: number;
  condition: number;              // 0..1
  damage: number;
  idealRangeTiles: number;
  maxRangeTiles: number;
  loudness: number;
  windupSeconds: number;
  recoverySeconds: number;
  reloadSeconds: number;
}
```

M1 starts with only a few serviceable firearm rounds in the vessel. Weapons and ammunition are placed in named containers and are not replenished from an infinite global pool. A firearm emits a sound event even when it misses. The Rogue is not made fair by giving every crew member a gun; it is made answerable through coordinated fire, traps, restraints, doors, and airlock tactics.

## Damage, wounds, and recovery

Damage is applied as an event with a source, location, severity, and wound type. The HUD compresses details into HP and Bleed, while examination text names what is actually known.

```ts
interface Wound {
  id: string;
  kind: "blunt" | "laceration" | "puncture" | "fracture" | "burn" | "vacuum";
  location: string;
  severity: number;               // 0..1
  bleedPerSecond: number;
  treated: boolean;
  causedAtTick: number;
}
```

- HP at zero incapacitates a human; a short grace/recovery state can be defined by the scenario. Do not make all hits instant death.
- Bleed is a cumulative rate/severity signal. Untreated wounds lower HP over time and produce blood traces that can be examined or sensed.
- The Rogue has higher health and physical resistance, not immunity. Coordinated firearm damage, traps, restraint, and ejection can stop it.
- Recovery takes time and may require a safe location, bandage, or Medbay fixture; the player cannot pause the simulation to heal for free.

## Grapple and close-quarters state machine

```text
FREE
  | valid adjacent grab + wind-up + contest won
  v
HELD <---- escape struggle / stamina contest ----> HELD
  | pin                         | choke
  v                             v
PINNED                     CHOKING
  | release / escape             | hold completes / release
  +-------------> FREE           +-----> INCAPACITATED

HELD -- shove --> STAGGERED / collision resolution --> FREE
HELD -- throw --> AIRBORNE -> wall/floor/airlock collision -> FREE or INCAPACITATED
```

Grapple checks resolve once at the end of a wind-up, then every struggle interval. They compare strength, footing, current fatigue, and target state. The Rogue has a proposed 1.8x human baseline in a direct one-on-one strength contest. Multiple assisting humans add diminishing help; this is a containment opportunity, not a guaranteed dogpile. A restrained/incapacitated body becomes an `EntityState` with persistent location and can be released or dragged.

Proposed contest, rolled once from the combat PRNG per check:

```text
fatigueRatio = fatigue / 100
attackerScore = strength * (0.65 + 0.35 * staminaRatio)
              + footingBonus + assistBonus
              - fatigueRatio * 30 - injuryPenalty
defenderScore = strength * (0.65 + 0.35 * staminaRatio)
              + escapeSkill + footingBonus
              - fatigueRatio * 30 - restraintPenalty
success = attackerScore + random(0, 20) > defenderScore + random(0, 20)
```

`staminaRatio` and `fatigueRatio` are 0..1; `strength`, skill, footing, assist, injury, restraint, and random terms are points on a 0..100 scale. Each additional helper contributes 50% of the previous helper's `assistBonus`, capped at two helpers for the first slice. `strength` is 100 for a baseline human and 180 for the baseline Rogue; contextual modifiers are explicit and logged. This preserves a strong asymmetry without making outcomes deterministic.

### Physical interactions

- **Grab:** requires adjacency, line of interaction, free hand, and an unrestrained target. Misses produce a short recovery and sound.
- **Pin:** spends continuous stamina and control; the target can struggle. A second character can interrupt.
- **Choke:** slow control action; duration is long enough to invite interruption. A non-lethal result is preferred over hidden instant-kill logic.
- **Shove:** short wind-up, directional impulse, brief stagger. Wall impact uses collision and can add blunt injury.
- **Throw:** stronger impulse, higher exertion, trajectory clamped to traversable space; walls, fixtures, and room edges resolve physically. A target is never silently teleported.
- **Drag:** lower movement speed, sustained stamina cost, collision-aware body movement. Dragging a corpse leaves evidence and exposes the dragger.
- **Airlock ejection:** only occurs through the airlock state machine in [[05_Ship_Map_&_Tooling]], never through a generic damage shortcut.

The exact input mapping and decompression sequence are open Q&A locks. World effects remain command-based so bindings can change without rewriting these systems.

## Stamina, fatigue, and encumbrance

Stamina is a short action resource; Fatigue is the slower moodle. Sprinting, grappling, struggling, dragging, and repeated melee attacks spend stamina. Low stamina increases recovery time and makes actions less reliable. Fatigue reduces movement and aim focus rate. Inventory weight affects acceleration and movement speed with diminishing returns; it must not make a character immobile from one ordinary item.

## Combat telemetry and feedback

- Show a shrinking focus reticle, not a detached floating accuracy badge.
- Telegraph attack wind-up through animation pose, facing, sound, and a short body-language cue.
- Communicate hit, graze, armor stop, interruption, restraint, and escape through readable animation plus terminal log.
- Use sound rings as brief acoustic visualization only after an event has been simulated; radius/attenuation is authoritative in the sound system.
- Avoid random screen shake on every hit. A major impact can trigger a brief camera impulse; Sync Drift effects are distinct and threshold-driven.