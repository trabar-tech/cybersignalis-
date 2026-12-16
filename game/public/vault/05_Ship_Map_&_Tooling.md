---
id: 05-map
title: Ship Map, Vents, Prop Manifest & Validator Tooling
type: world
status: consolidated (M2.5)
milestone: 2
tags: [map, ascii, layout, validation, tooling, props, enclosure, vents]
up: "[[00_Master_GDD]]"
links: ["[[00_Master_GDD]]", "[[01_Engine_&_Camera]]", "[[03_AI_GOAP_&_Reactions]]"]
---

# 05 · Ship Map, Vents, Prop Manifest & Validator Tooling

## 1. Starter Vessel — *Pale Horse Mk.II* (`30 × 20`, Fully Enclosed)

Compact salvage tug featuring **six hermetically enclosed compartments**, a 4-hatch central Cargo hub, bulkhead cover pillars in the north/south/east/west corridors, **9 maintenance crawlspace vents** (`v`), and a **single-hatch starboard Airlock** with an **exterior** control panel. Every room can be sealed by barricading its hatches — but vents remain as crawlspace shortcuts.

```
##############################
#BBBBBBBBv..##..##..vMMMMMMMM#
#BBBBBBBB#..........#MMMMMMMM#
#BBBBBBBB+..........+MMMMMMMM#
#BBBBBBBB#..........#MMMMMMMM#
#BBBBBBBB#..##..##..#MMMMMMMM#
##v#+#####..........###v#+####
#............................#
#........###v+#####.......####
#..###...#CCCCCCCC#..##...#AA#
#........+CCCCCCCC+.......+AA#
#..###...#CCCCCCCC#..##...#AA#
#........#####+####.......####
#............................#
##v#+#####..........###v#+####
#EEEEEEEE#..##..##..vQQQQQQQQ#
#EEEEEEEEv..........#QQQQQQQQ#
#EEEEEEEE+..........+QQQQQQQQ#
#EEEEEEEE#..........#QQQQQQQQ#
##############################
```

Legend: `#` Bulkhead · `+` Hatch (`13` total) · `v` Vent (`9` total) · `.` Corridor · `B` Bridge · `M` Medbay · `C` Cargo · `E` Engineering · `Q` Quarters · `A` Airlock.

## 2. Compartments, Hatches & Vents

| Code | Compartment | Bounds | Anchor | Hatches | Vents |
|---|---|---|---|---|---|
| `01` | **Bridge** | `(1..8, 1..5)` | `(4.5, 4.5)` | `E(9,3) S(4,6)` | `(9,1) (2,6)` |
| `02` | **Medbay** | `(21..28, 1..5)` | `(24.5, 4.5)` | `W(20,3) S(25,6)` | `(20,1) (23,6)` |
| `03` | **Cargo** | `(10..17, 9..11)` | `(13.5, 10.5)` | `N(13,8) W(9,10) E(18,10) S(14,12)` | `(12,8)` |
| `04` | **Engineering** | `(1..8, 15..18)` | `(4.5, 17.5)` | `N(4,14) E(9,17)` | `(2,14) (9,16)` |
| `05` | **Quarters** | `(21..28, 15..18)` | `(24.5, 16.5)` | `N(25,14) W(20,17)` | `(23,14) (20,15)` |
| `06` | **Airlock** | `(27..28, 9..11)` | `(27.5, 10.5)` | `W(26,10)` *(sole gate)* | — |

### Vent Rules

- **Walkable** for pathfinding (BFS routes through them automatically — Unit 07 flanks barricaded rooms through vents).
- **Sight-blocking:** vent grates block `lineOfSight` and vision-cone rays like walls.
- **Concealment:** an entity standing on a vent tile is spotted at `55%` range (`canSeePoint` multiplier).
- **Not barricadable** (crawlspace grates), but a barricade can be manually placed on a vent tile to block it.
- Rendered as a teal grate diamond on the floor; `IN VENT` moodle pill while standing on one.

## 3. Verified Fixture Coordinates

- **Bridge:** Consoles `(2,1) (4,1) (6,1)`, **Comms Relay `(7,2)`** [solid mast], Captain's Chair `(4,3)` [walkable], Nav Table `(6,4)` [low], Conduit `C1 (1,4)`.
- **Medbay:** Med Beds `(22,1) (25,1)` [walkable], Autoclave `(28,1)`, Surgical Table `(24,3)` [low], Med Locker `(21,5)`, Morgue Drawer `(28,4)`.
- **Engineering:** Tool Locker `(1,15)`, O₂ Scrubber `(8,15)`, Reactor Cores `(5,16) (6,16)`, Conduit `C2 (1,18)`, Fuel Cell `(7,18)`.
- **Quarters:** Bunks `(22,15) (27,15) (22,18) (27,18)` [walkable], Crew Locker `(28,16)`, Mess Table `(25,17)` [low], Conduit `C3 (28,18)`.
- **Cargo:** Weapon Locker `(10,9)`, Crates `(15,9) (10,11) (17,11)`, Ration Crate `(12,11)`, Conduit `C4 (17,9)`.
- **Corridor:** **Airlock Control** `(25,9)` *(exterior to `D-AIRLOCK`)*, Conduit Runs `(14,1) (15,18) (1,8) (1,12)` [low].

## 4. Ten-Rule Hull Validator (`validateShipDetailed`)

Runs at boot, in `scripts/simtest.ts`, and live in **Vault → Hull Validator** (with one-click **Copy Blueprint JSON** via `exportBlueprintJson()`):

1. `R1_GEOMETRY` — Exact `30×20` dimensions and sealed outer bulkhead perimeter.
2. `R2_CONNECTIVITY` — Single connected walkable component accounting for solid props.
3. `R3_ANCHORS` — Every compartment anchor sits on an unblocked tile.
4. `R4_HATCHES` — Exact parity between ASCII `+` tiles and `DOORS`, with `>= 2` unobstructed adjacent tiles each.
5. `R5_PROPS` — No prop on a wall/hatch and zero duplicate-tile overlaps.
6. `R6_AIRLOCK` — Airlock reachable and gated by strictly `1` hatch (`D-AIRLOCK`).
7. `R7_REACHABILITY` — Every fixture has an adjacent reachable interaction tile.
8. `R8_ENCLOSURE` — Every compartment's perimeter exits **only** through `#` bulkheads, `+` hatches, or `v` vents (zero unsealed wall gaps).
9. `R9_SPAWNS` — All `12` crew spawns (1 player + up to 11 NPCs) + `1` threat spawn pass radius-aware `isCircleBlocked`.
10. `R10_VENTS` — At least `6` vents; each has `>= 2` open sides and no vent chains.
