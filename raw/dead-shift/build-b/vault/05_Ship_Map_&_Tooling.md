---
id: 05_Ship_Map_&_Tooling
title: Starter Vessel, Map, and Tooling
type: level-design
status: proposed
version: 0.1.0
updated: 2026-04-14
tags: [ship, map, airlock, examination, tooling]
---

# [[05_Ship_Map_&_Tooling]]

## Starter-vessel layout

The starter ship is one compact deck, not a procedural maze. The corridor layout lets the player learn routes while doors and failing systems change their tactical meaning. Five functional areas are required: Bridge, Medbay, Engineering, Crew Quarters, and Cargo/Airlock. The Airlock is a pressure-controlled sub-room connected to Cargo.

```text
                          +-----------+
                          |  BRIDGE   |
                          +-----D-----+
                                |
+---------------+ D +-----------+-----------+ D +---------------+
| CREW QUARTERS |---|      CENTRAL SPINE    |---| MEDBAY        |
+---------------+   +-----------D-----------+   +---------------+
                                |
                                D
                      +---------+---------+
                      | ENGINEERING       |
                      +---------D---------+
                                |
                                D
                      +---------+---------+
                      | CARGO             |
                      +---------D---------+
                                |
                                D
                      +---------+---------+
                      | AIRLOCK / OUTER   |
                      +---------D---------+
                                |
                           OUTER HATCH
```

`D` marks an interactable door/hatch. The drawing is a connectivity blueprint; exact tile art and fixture locations are implementation details. The lower spine can be a short service passage between Engineering and Cargo; do not make either room reachable only by walking through the other room's machinery.

### Room program

| Area | Required fixtures | Play purpose |
|---|---|---|
| Bridge | Ship status console, radio, escape-pod status | Information and restoration/escape choices; high-value but exposed |
| Medbay | Surgical table, med locker, Morgue/holding bay | Wound stabilization, cyberware installation, corpse loop |
| Engineering | O2 scrubber access, conduit/power panel, tools | Ship-first repair duties and sabotage response |
| Crew Quarters | Bunks, personal lockers, rest point | Recovery, occupation start variation, civilian refuge |
| Cargo | Supply stacks, sparse weapon/tool containers, inner airlock controls | Loot risk, crate cover, staging bodies or equipment |
| Airlock | Inner hatch, pressure/cycle controls, outer hatch, safety markings | Ejection, evacuation, and decompression risk |

### Suggested logical tile placement

Coordinates are tile-space and may shift during implementation while retaining adjacency. Deck target is approximately 44 x 30 tiles before decorative wall thickness.

| Area | Origin | Footprint |
|---|---:|---:|
| Bridge | (17, 1) | 10 x 6 |
| Crew Quarters | (1, 9) | 12 x 7 |
| Central Spine | (14, 7) | 15 x 3 plus north/south connectors |
| Medbay | (31, 9) | 11 x 8 |
| Engineering | (10, 18) | 13 x 8 |
| Cargo | (25, 19) | 12 x 8 |
| Airlock | (37, 20) | 6 x 6 |

Door IDs are stable across the map: `D_BRIDGE`, `D_QUARTERS`, `D_MEDBAY`, `D_ENGINEERING`, `D_CARGO`, `D_INNER_AIRLOCK`, and `D_OUTER_HATCH`. Doors have open/closed/locked/barricaded/jammed condition, integrity, sound transmission, and pressure-seal state. A barricade is physical state, not just a closed-door flag.

## Room and ship systems

```ts
interface ShipMap {
  width: number;
  height: number;
  tiles: TileState[];
  doors: Record<EntityId, DoorState>;
  roomAt: Int16Array;             // -1 for passage/void; room index otherwise.
  nodes: Record<string, ShipSystemNode>;
}

interface DoorState {
  id: EntityId;
  pos: TileCoord;
  state: "open" | "closed" | "locked" | "barricaded" | "jammed";
  integrity: number;
  sealIntegrity: number;
  barricadeStrength: number;
  pressureRating: number;
  openSeconds: number;
  soundLoss: number;
}

interface ShipSystemNode {
  id: string;
  kind: "power" | "scrubber" | "conduit" | "radio" | "escape_pod" | "airlock";
  roomId: RoomId;
  condition: number;
  powered: boolean;
  linkedNodeIds: string[];
}
```

Room pressure and oxygen quality are state, not visual labels. A damaged scrubber lowers oxygen quality in connected rooms over time; a leak lowers pressure based on breach size and door seals. Repair actions have durations and can be interrupted. M1 can use simple deterministic room exchange rather than fluid simulation; it must still create a meaningful gradient and clear hazard messaging.

## Airlock state machine

The Airlock has two independent hatch entities and a controller. The interlock prevents both hatches being open simultaneously unless deliberately damaged/overridden. The default proposed safe sequence is:

```text
SEALED -> INNER_READY -> INNER_OPEN -> INNER_SEALED -> CYCLING
      -> OUTER_READY -> OUTER_OPEN -> OUTER_SEALED -> EQUALIZING -> SEALED
```

The controller validates pressure, hatch state, power, and manual override. A cycle takes several simulated seconds and is audible. An emergency override can bypass a jammed controller but produces a dangerous, visible, and noisy state. A target must be physically pushed/carried through the inner threshold and then the outer threshold while the outer hatch is open; no global eject command teleports a target.

**Unresolved safety rules:** whether opening to vacuum causes immediate fatality or a short exposure window; the duration of decompression; whether the room outside the Airlock is pulled by an open hatch; and the permitted ejection sequence are locked by Design Q&A. Proposed default: interlocked hatches, short cycle, severe but not instant exposure, and a clear warning before an override.

## Examine inspector

The inspector is a context-sensitive text log, not a general-purpose encyclopedia. It accepts a target ID plus observer state and emits a short set of fact-backed lines:

```ts
type KnowledgeLevel = "visible" | "inferred" | "unknown";

interface ExamineFact {
  subjectId: EntityId;
  key: string;
  value: string;
  level: KnowledgeLevel;
  observedAtTick: number;
  source: "sight" | "touch" | "tool" | "training" | "radio";
}
```

Supported first-pass targets:

- Wounds: visible bleeding, bruising, posture, breath; treatment status only if seen or checked.
- Cyberware: exposed hardware can be described visually; function/stability requires appropriate inspection.
- Blood trails: direction and age estimate are uncertain; do not reveal the owner unless identified.
- Airlocks and doors: hatch state, controller indicators, pressure warning, visible damage/barricade.
- Suspicious behavior: report an observed cue such as repeatedly checking a sealed door; do not label an NPC guilty or hostile without evidence.
- Corpses and restraints: observable condition, position, drag marks, and actions performed on the body.

Example:

```text
The worker is pressed behind a cargo brace, one hand over their mouth. They keep glancing toward the inner hatch.
They have not raised a weapon. You cannot tell whether they heard your last movement.
```

Examine is invoked through the current interaction target and writes a terminal entry. If live state is unseen, the inspector may describe only the observer's last memory, clearly labeled as stale.

## Loot, containers, and body interactions

Containers are world entities with inventory, lock state, and noise cost. Open/search/take actions take time and can be interrupted. Each item has mass, condition, category, and optional rarity. The UI shows one target's contents when accessed; no card grid of every ship resource is exposed at once.

Corpses are movable entities. `Drag`, `Release`, `Examine`, `Treat`, `Harvest`, and `LoadIntoAirlock` are commands validated by range, body state, available hands/tools, and current hatch state. A body can block a doorway or make a hiding place conspicuous. Crew may notice both the body and the act of moving it.

## Sound and lighting affordances

- Engineering work, door impacts, gunshots, alarms, dragging, and airlock cycles emit distinct sound event types.
- Emergency lights can distinguish powered, low-power, and unpowered areas without a dynamic-light dependency.
- The vision renderer can use a cone mask and local line-of-sight darkness; do not place floating room labels over the hero view.
- Acoustic ripples are subtle, transient, and only drawn when relevant to the observing character.

## Tooling and debug mode

The development-only overlay toggles:

- Grid, room and door IDs, collision, interaction radius.
- Player and crew FOV cones with blocked ray segments.
- Memory ghost positions and age per observer.
- Sound flood values and listener thresholds.
- Current GOAP goal/action/path and intent score per NPC.
- Room pressure/O2/power, scrubber links, airlock controller state.
- Damage, wound, body, and inventory IDs.

Keep debug rendering read-only. A debug inspector may issue explicit console actions only in dev mode; it must not become a hidden dependency of normal play.