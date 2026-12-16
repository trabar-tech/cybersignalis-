---
id: 01_Engine_&_Camera
title: Engine and Camera Architecture
type: technical-design
status: proposed
version: 0.1.0
updated: 2026-04-14
tags: [engine, canvas, simulation, vision, camera]
---

# [[01_Engine_&_Camera]]

## Runtime architecture

The Phase 2 game is a single HTML document. Keep code in named modules/sections inside one inline `<script>` and use no runtime library. The game is still data-oriented: systems accept `WorldState` and issue commands/events rather than writing into Canvas drawing code.

```text
Bootstrap
  -> Run Setup / SandboxConfig
  -> Input Mapper -> Command Queue
  -> Fixed-step World Simulation
       -> Needs / Movement / Doors / Combat / Sound / Perception / GOAP
  -> Immutable render snapshot
       -> IsometricCanvasRenderer
       -> Diegetic HUD / Radio log / Examine inspector
```

Suggested code boundaries inside the file:

| Boundary | Responsibility |
|---|---|
| `Core` | Seeded PRNG, fixed-step clock, event queue, IDs, save/load |
| `World` | Rooms, tile grid, doors, fixtures, items, pressure, actors |
| `Systems` | Movement, vision, sound, combat, survival, AI, interaction |
| `Input` | Convert keyboard/pointer state into commands; no direct state mutation |
| `Render` | Isometric drawing, memory ghosts, targeting, effects; read-only |
| `UI` | Role setup, sandbox controls, moodles, terminal, examination |

## Simulation clock

Use a 20 Hz fixed tick (`SIM_DT = 0.05`). Render independently at the browser refresh rate. Clamp real-frame delta to 0.25 seconds to avoid a tab-resume spiral. Tactical pause sets effective simulated delta to zero but does not stop UI focus, menu input, or animation that is explicitly cosmetic.

```js
const SIM_DT = 0.05;
const SPEEDS = [1, 2, 4];

function frame(realDelta) {
  const clamped = Math.min(realDelta, 0.25);
  if (run.paused) accumulator = 0;
  else accumulator += clamped * SPEEDS[run.speedIndex];
  while (accumulator >= SIM_DT) {
    simulateWorld(SIM_DT);
    accumulator -= SIM_DT;
  }
  renderFrame(accumulator / SIM_DT);
}
```

On pause, clear or preserve the accumulator consistently; do not execute catch-up ticks after unpausing. Speed affects simulation time, so aim focus, fatigue, AI, sound, and the shift timer all advance in simulated seconds. The exact Shift-clock behavior is a final Q&A lock.

### Run state machine

```text
BOOT -> SETUP -> RUNNING <-> PAUSED -> ENDED
                         ^              |
                         +-- restart ---+
```

`ENDED` stores an outcome and immutable summary. `Continue Endless` is a choice to remain in play, not a win screen; it is only offered in Endless mode or after a named outcome when configured.

## Canonical state schemas

Use integer tile coordinates for simulation and floating world coordinates only for interpolation/physics. Keep `EntityId` stable for the life of a run.

```ts
type EntityId = string;
type RoomId = string;
type TileCoord = { x: number; y: number };
type Vec2 = { x: number; y: number };

interface WorldState {
  seed: number;
  tick: number;
  elapsedSimSeconds: number;
  run: RunState;
  map: ShipMap;
  entities: Record<EntityId, EntityState>;
  rooms: Record<RoomId, RoomState>;
  soundEvents: SoundEvent[];
  eventLog: GameEvent[];
}

interface EntityState {
  id: EntityId;
  kind: "human" | "rogue" | "item" | "fixture" | "projectile";
  pos: Vec2;                     // World tile-space; not screen coordinates.
  roomId: RoomId | null;
  facingRad: number;
  z: number;
  alive: boolean;
  collisionRadius: number;
  renderProfileId: string;
  character?: CharacterState;
  item?: ItemState;
}

interface CharacterState {
  role: "crew" | "rogue";
  occupationId?: string;
  traits: string[];
  hp: number;                    // 0..100
  bleed: number;                 // 0..100; 100 is critical ongoing loss
  stress: number;                // 0..100
  oxygen: number;                // 0..100
  fatigue: number;               // 0..100
  syncDrift: number;             // 0..100
  inventoryIds: EntityId[];
  movementState: MovementState;
  combatState: CombatState;
  restraintState: RestraintState;
  ai?: AIState;
}

interface RoomState {
  id: RoomId;
  pressure: number;              // 0..1 normalized to ship nominal pressure
  oxygenQuality: number;         // 0..1
  power: number;                 // 0..1
  smoke: number;                 // 0..1
  visibleToPlayer: boolean;
  fixtures: EntityId[];
}
```

Tile truth, doors, map bounds, walls, room ownership, and fixtures belong to `ShipMap`; actor state does not. Room `visibleToPlayer` is a derived convenience and must not replace per-actor visibility.

## Isometric projection

The map is a logical orthogonal grid viewed through an isometric projection. Start with a 64 x 32 logical tile. Keep camera zoom and pan outside world coordinates.

```text
screenX = originX + (worldX - worldY) * tileWidth / 2
screenY = originY + (worldX + worldY) * tileHeight / 2 - elevationPx

worldX = ((screenX - originX) / (tileWidth/2) + (screenY - originY) / (tileHeight/2)) / 2
worldY = ((screenY - originY) / (tileHeight/2) - (screenX - originX) / (tileWidth/2)) / 2
```

Transform input through the inverse projection before selecting tiles. Actors are sorted by `worldX + worldY` plus a stable tie-breaker. Draw room floors first, then shadows/occluders, actors and fixtures, local effects, visibility mask, and UI. Never sort based on screen pixels after zoom.

## Movement, collision, and navigation

- WASD is the proposed direct movement scheme; normalize diagonal input so diagonal speed is not higher.
- Character acceleration/deceleration is low and deliberate. Fatigue and encumbrance change speed, not the coordinate system.
- A tile is traversable if its collision flag allows the character's radius and the blocking door is open. Use continuous collision against wall segments for the final move to prevent corner clipping.
- NPC routes are A* over walkable tile centers with a small room/door cost. Repath after blocked movement, door state changes, or stale path age; do not repath every tick.
- A held/grappled character has constrained locomotion and follows the grabber's position with collision checks. Dragging bodies has a distinct lower speed and stamina cost.

## Strict perception and memory ghosts

The visibility system is per observer. A target is currently visible only when all conditions pass:

```text
distance(observer, target) <= observer.sightRange
abs(wrapAngle(targetBearing - observer.facingRad)) <= observer.fovRadians / 2
raycast(observer.eyeTile, target.eyeTile) has no opaque tile, wall, or closed opaque door
target is not fully occluded by a nearer opaque entity
```

Proposed baseline: crew FOV 90 degrees and range 8 tiles; Rogue FOV 110 degrees and range 10 tiles. Brightness, smoke, cover, and cyberware can modulate range later without bypassing the ray test. An observer may only see itself, current targets, and actual witnessed effects.

When a target leaves sight, write a snapshot for that observer, not a global entity flag:

```ts
interface PerceptionMemory {
  observerId: EntityId;
  targetId: EntityId;
  lastSeenPos: Vec2;
  lastSeenFacing: number;
  lastSeenProfileId: string;
  seenAtTick: number;
  confidence: number;             // 1 at sight loss; decays to 0.
}
```

Proposed ghost fade: `alpha = max(0, 1 - ageSeconds / 8) * 0.38`. Render a wireframe/static silhouette only where the observer last saw the target. Ghosts cannot be targeted, clicked, path-found to, or used as current AI sensor data. Each observer has separate memory; player and crew may disagree.

## Sound propagation

Sound is a simulation event that propagates through the walkable ship graph. It is not a screen-space ripple alone.

```ts
interface SoundEvent {
  id: string;
  sourceId: EntityId | null;
  origin: Vec2;
  createdAtTick: number;
  loudness: number;               // 0..100
  radiusTiles: number;
  kind: "footstep" | "impact" | "gunshot" | "door" | "alarm" | "voice" | "decompression";
  heardBy: Record<EntityId, number>; // Per-listener confidence/intensity.
}
```

Use a bounded Dijkstra flood with tile-distance attenuation. Closed doors, bulkheads, and sealed airlocks impose strong loss; open corridors transmit farther. A listener reacts only when its computed signal exceeds its hearing threshold. Gunshots have the largest M1 radius. Ripple graphics are drawn only for sounds the player can plausibly hear or see through an instrument.

## Renderer contract and later camera seam

```ts
interface WorldRenderer {
  render(snapshot: RenderSnapshot, view: CameraView): void;
  screenToWorld(point: Vec2, view: CameraView): Vec2 | null;
}
```

`IsometricCanvasRenderer` is M1/M2. A later `FirstPersonRaycastRenderer` may replace the view and add a 3D raycast, but must consume the same collision map, doors, actors, lights, and perception state. Camera mode never changes simulation FOV or grants extra information. First person is not part of the playable milestone scope.

## Determinism, save, and debug hooks

- Use one seeded PRNG stream per subsystem (`world`, `ai`, `combat`, `cosmetic`) so a new cosmetic effect does not change a combat roll.
- Every meaningful state change emits a small event: `DoorChanged`, `DamageApplied`, `BodyMoved`, `ThreatCueObserved`, `SoundCreated`, `RoomConditionChanged`.
- Save the seed, tick, configuration, entity/room/map state, AI plans, and relevant memories. Do not serialize Canvas objects or DOM nodes.
- Debug overlays should toggle tile collision, room IDs, current FOV/raycast blocks, sound intensity, A* paths, AI goal/action, threat intent, and memory age.
- M1 performance budget: 6 characters plus fixtures on a compact deck, 20 Hz simulation, 60 Hz render target on a typical desktop browser. Use one Canvas and redraw; no per-entity DOM.