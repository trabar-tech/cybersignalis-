---
id: 01-engine-camera
title: Engine, Perception & Camera Seam
type: architecture
status: consolidated (M3.0)
milestone: 3
tags: [engine, renderer, vision, lighting, ghosts, acoustics, camera, first-person]
up: "[[00_Master_GDD]]"
links: ["[[00_Master_GDD]]", "[[02_PZ_Combat_&_Signalis_Aim]]", "[[05_Ship_Map_&_Tooling]]"]
---

# 01 · Engine, Perception & Camera Seam

## 1. Modular Simulation Layout (`src/game/`)

The simulation is split into strict, acyclic modules so gameplay stays decoupled from React and Canvas:

| Module | Responsibility |
|---|---|
| `types.ts` | Shared interfaces, `SfxEvent`, `MemoryEntry`, `ExamineTarget`, `Game` |
| `catalog.ts` | Constants, `CYBERWARE`, `ROLE_INFO`, `QUICK_CHAT`, `MUTATOR_PRESETS`, pure math |
| `ship.ts` | Enclosed `30×20` hull + 9 vents, O(1) lookups, circle collision, BFS, 10-rule & JSON blueprint validators |
| `camera.ts` | `GameCamera`, `worldToScreen`, `screenToWorld`, `worldDirToIso`, FP raycast visor |
| `person.ts` | Name-keyed appearance & bio, 6-part wounds, splints, `woundMods`, `partSeverity` |
| `models.ts` | Procedural PZ-proportioned crew & SIGNALIS Replika rigs (carry, kneel, rest, wounds, grapple bar) |
| `sim.ts` | Shared queries, LOS, comms range, acoustics, decals, SFX queue, combat, `tuckIn`, `storeInMorgue`, `sabotageRelay` |
| `social.ts` | Courage utility, honest casualty leads, mourning, search, rotating Alpha/Beta/Gamma duty shifts |
| `ai.ts` | Crew GOAP, duty shifts, 4-rung psychology, Threat AI (sweep, escort, sabotage), 5-tactic adaptive window |
| `examine.ts` | LOS-honest SS13 forensic inspector, `pickExamineTarget`, `contextPrompt` |
| `engine.ts` | `createGame`, `stepGame`, validated player actions, kinematics, moodles, endings, archive |
| `render.ts` | Zoomable isometric 2.5D renderer, PZ wall cutaway, offscreen lighting, ghosts, reticle |
| `audio.ts` | Reactive reactor drone, mute toggle, distance-attenuated `flushSfxQueue` |

## 2. Deterministic Fixed-Step Loop

```ts
const FIXED_DT = 1 / 30;
if (game.hitstopT > 0) { game.hitstopT -= realDt; return; }
game.simAcc = min(0.25, game.simAcc + realDt * game.speed); // 0, 1, 2, 4
while (game.simAcc >= FIXED_DT) {
  simulateTick(game, FIXED_DT);
  game.simAcc -= FIXED_DT;
}
```

SFX are never fired optimistically from key handlers; simulation actions push `SfxEvent` items onto `game.sfxQueue`, which `GameCanvas` flushes each frame with distance attenuation (`1 - d / 18`).

## 3. Isometric Projection, Zoom & Wall Cutaway

```
TILE_W = 64, TILE_H = 32, WALL_H = 32, zoom ∈ [0.72, 1.48]
screenX = (wx - wy) * 32 * zoom + camX
screenY = (wx + wy) * 16 * zoom + camY
```

- **Direction Projection (`worldDirToIso`):** Converts world-space `facing` into `(cos - sin, (cos + sin) * 0.5)` normalized so weapons, visors, facing ticks, and melee cleave arcs align exactly with the cursor.
- **PZ Wall Cutaway:** Bulkhead tiles sitting immediately south/in-front of the player (`x + y > px + py - 0.1` within screen-overlap bounds) drop to `34%` height and `48%` opacity so enclosed rooms never obscure the player.

## 4. Offscreen Lighting, Vision Cone & Peripheral Halo

A cached **half-resolution** offscreen canvas renders the darkness shroud (`rgba(2,5,8,0.72)` when `darkness` is on, `0.18` when off), then punches out light via `destination-out`:

1. **Ambient fixture pools** (`SHIP_LIGHTS`: Bridge teal, Medbay cool mint, Engineering pulsing amber reactor, Airlock pulsing crimson) at low alpha so hull geometry reads darkly.
2. **Raycasted `360°` peripheral halo** (`32` rays, `2.2` tiles) — obeys walls and intact barricades.
3. **Raycasted primary vision cone** (`68` rays, `8.5` tiles crew / `10.5` tiles Unit 07, binary-refined wall hit).

Entities (including **corpses**) are strictly culled unless `canSee(player, entity, true)` returns true.

## 5. True-Pose Memory Ghosts & Diegetic Barks

`MemoryEntry` stores `pos`, `facing`, `t`, `confidence`, `action`, `downed`, `dead`, `faction`, and `callsign`. Once out of LOS, live sprites vanish and a dashed humanoid/Replika (or prone) silhouette renders above the fog with a decaying confidence bar (`14 s` for live targets; `~31 s` for corpses).

Local and radio speech also emit brief `2.8 s` diegetic **speech barks** above visible or nearby (`<= 8 m`) speakers.

## 6. Experimental First-Person Visor (`Tab`)

`renderFirstPersonVisor` casts `128` horizontal columns against walls, sealed airlock glass, barricades, and tall props with bulkhead rib shading, horizontal accent bands, billboarded entities/corpses, muzzle flash, weapon sway, compass heading, and the SIGNALIS reticle — sharing the exact same `Game` state.
