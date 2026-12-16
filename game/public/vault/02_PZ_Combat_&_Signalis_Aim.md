---
id: 02-combat
title: PZ Physicality × SIGNALIS Aim
type: mechanics
status: consolidated (M2.5)
milestone: 2
tags: [combat, aiming, stamina, encumbrance, grapple, shove, barricades, airlock, seal]
up: "[[00_Master_GDD]]"
links: ["[[00_Master_GDD]]", "[[01_Engine_&_Camera]]", "[[03_AI_GOAP_&_Reactions]]", "[[04_Cybernetics_&_Moodles]]", "[[07_Persons_&_Models]]"]
---

# 02 · PZ Physicality × SIGNALIS Aim

## 1. Deliberate SIGNALIS Aim-Focus & Wander

Holding `RMB` narrows a four-bracket converging reticle toward lock (`FOCUS_TIME = 1.55 s` base, `×0.55` with Kestrel Optics, slowed by `fatigue` and `stress`):

```
accuracy = clamp(
  0.18 + focus * 0.62
  + (has("kestrel_optic") ? 0.15 : 0)
  - (stress / 100) * 0.35
  - (fatigue / 100) * 0.25
  - (isMoving ? 0.22 : 0)
  - max(0, encumbranceKg - 6) * 0.025
  - (sync >= 70 ? 0.14 : 0)
  - woundAimPenalty (arm/head wounds, max 0.40),
  0.05, 0.96
)
```

- **Aim Wander:** Dual-frequency Lissajous drift scales with `stress > 30`, `fatigue > 45`, and `sync > 60` (`×0.42` with Kestrel Optics).
- **Raycasted Ballistics:** Tracers terminate at the struck target or the first blocking wall/tall prop/intact barricade, spawning sparks and a forensic `scorch` decal on misses. Empty triggers play `dryfire` and prompt `[X] SWAP`.
- **Weapon Swap (`X`):** Security spawns with a backup `wrench`; looting the Cargo Weapon Locker preserves your prior melee weapon as `secondaryWeapon`.

## 2. Weapons & Lethality

| Weapon | Damage | Stamina | Cooldown | Noise | Bleed Mult | Notes |
|---|---|---|---|---|---|---|
| Wrench | 12–20 | 14 | 0.78 s | 3.5 | ×0.48 | `22` barricade dmg; backup melee |
| Scalpel | 9–15 | 9 | 0.62 s | 3.5 | ×0.85 | High-bleed surgical blade |
| Sidearm | 28–44 | 6 | 0.90 s | 14.0 | ×0.55 | Staggers Unit 07; `35 ms` hitstop |
| Claws (Unit 07) | 22–34 | 14 | 1.12 s | 5.0 | ×0.48 | `34` barricade dmg; heavy knockback |
| Scrap Lure (`Q`) | 0 | 0 | — | 8.5 | 0 | Consumes 1 scrap; draws Unit 07 |

`HP <= 0` → `DOWNED` (prone, bleeding, can still radio `1–5` for triage). `HP <= -25` → `DECEASED` (corpse remains visible, draggable, and harvestable).

## 3. Kinematic CQC: Shove, Grab, Choke, Struggle & Throw

- **Context `Space`:**
  - *When grabbed:* **Struggle** (`+11` struggle, `-4` grabber stamina, `0.18 s` ICD).
  - *When holding a target:* **Choke** (hold; `30/s` choke, `-18/s` victim O₂, `-14/s` grabber stamina; `100` → non-lethal `UNCONSCIOUS`).
  - *Otherwise:* **PZ Shove** (`10` stamina, `0.55 s` CD, `2.25` tile reach, knockback impulse & `0.65 s` stagger).
- **Grab (`G`):** Range `1.9` tiles, `12` stamina. Pressing `G` again releases cleanly. Victim placement steps back along `[0.68, 0.48, 0.28]` using `isCircleBlocked` so **rotating never clips a victim inside a bulkhead**.
- **Perfect Break:** When struggle crosses `80`, a `0.35 s` window opens. A single deliberate final heave (last press within `0.35 s`, previous press more than `0.5 s` earlier) breaks free **and** staggers the grabber (`1.6 s` attack lockout, `-20` stamina). Mashing never earns it.
- **Kinematic Throw (`T`):** Launches held target with velocity (`11.5` Threat / `8.2` Crew, `+2.5` Hydraulic Arm) + `8–13` throw damage. `updateKinematics` resolves friction and bulkhead/barricade collisions (`14–24 × speed` **WALL SLAM** damage, `+18` Bleed, `35` barricade damage, `7 m` impact sound).
- **Channelled Actions:** `Restrain` (`2.0 s`), `Barricade` (`1.1 s` / `0.65 s` Engineer), and `Repair` (`2.2 s` / `1.25 s` Engineer) show a diegetic ring + HUD bar and cancel on movement or incoming damage.
- **Drag (`E`):** Hauls any `downed`, `unconscious`, `restrained`, **or `dead`** body (`+6.0 kg`, leaves `drag_streak` decals when bleeding/dead). A merely `downed` crewmember can weakly refuse (`40%`, `5 s` cooldown); Unit 07's carry is exempt.

## 4. Three-Stage Barricades

| Stage | HP | Movement | Sightline |
|---|---|---|---|
| `INTACT` | `31–60` | Blocked | Blocked |
| `SPLINTERED` | `1–30` | Blocked | Leaks LOS |
| `BREACHED` | `0` | Open | Open (`9 m` crash + `splinter` decal) |

## 5. Hermetic Airlock Containment (`3.5 s`) & the Mag-Seal

- Operated from the **exterior** `AIRLOCK CONTROL` console at `(25, 9)` (or `V` near the panel). You must stand **outside** the chamber.
- Works on **any** occupant inside `(27..28, 9..11)` — restrained, downed, dead, **or a conscious Unit 07 lured/shoved inside**!
- Starting the cycle **mag-seals `D-AIRLOCK`** (blocks passage, keeps viewport glass visible) and sets **seal integrity `60`**. Pressing `E` at the console or `V` nearby **aborts** and unlocks the hatch.
- **A conscious, unrestrained Unit 07 fights back:** after a `0.8 s` grace she bashes the seal (`30` dmg / `0.9 s`). Ignored, she breaches it in `2.6 s` and escapes. Counterplay: restrain her first, or keep her staggered with shoves (`0.65 s` stagger vs `0.9 s` bash cadence) while the cycle runs. The HUD shows live seal integrity.
- On completion, **all** occupants are vented to void (destroying any unharvested cyberware; living crew logged as `EJECTED (ALIVE)`).

## 6. Encumbrance (`kg`)

```
loadKg = ammo*0.1 + bandages*0.2 + ties*0.15 + scrap*0.45 + stims*0.2
       + cyber*1.2 + looseCyber*1.0 + (secondaryWeapon ? 1.1 : 0)
       + (isDragging ? 6.0 : 0)
speedMult = clamp(1 - max(0, loadKg - 4.5) * 0.045, 0.58, 1.0)
canSprint = loadKg < 11.5 && stamina > 3 && !isDragging
```
