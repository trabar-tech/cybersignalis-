---
id: 04-cybernetics
title: Cybernetics, Surgery, Splints & Moodles
type: mechanics
status: consolidated (M2.5)
milestone: 2
tags: [cyberware, moodles, surgery, morgue, sync, psychosis, splint, neuro]
up: "[[00_Master_GDD]]"
links: ["[[00_Master_GDD]]", "[[02_PZ_Combat_&_Signalis_Aim]]", "[[03_AI_GOAP_&_Reactions]]", "[[07_Persons_&_Models]]"]
---

# 04 · Cybernetics, Surgery, Splints & Moodles

## 1. Streamlined Five-Moodle Simulation

Every living entity runs five survival channels plus combat `Stamina` and `LOAD (kg)`. Active conditions also light up as *PZ*-style **moodle pills** (`BLEEDING`, `HEMORRHAGE`, `ANXIOUS`, `PANIC`, `HYPOXIA`, `EXHAUSTED`, `HEAVY`, `OVERLOAD`, `DRIFT`, `PSYCHOSIS`, `BERSERK`, `IN VENT`):

| Channel | Range | Rise Drivers | Recovery | Consequence |
|---|---|---|---|---|
| **HP** | `-25..130` | Melee, gunfire, wall slam, bleed, hypoxia | Bandage (`+14/+26`), Stim (`+30`), Bed (`+16`) | `<= 0` `DOWNED`; `<= -25` `DECEASED`; `< 40` crimson vignette |
| **Bleed** | `0..100` | Claws, scalpel, gunshot, slam, open wounds, rough harvest | Bandage (`→ 0`) | `-bleed * 0.018 HP/s`; leaves `blood_drop` decals |
| **Stress** | `0..100` | Seeing Unit 07, gunfire, darkness, hull `<50%` | Bed (`-25`), Stim (`-20`), Autoclave (`-12`) | Slows focus, aim wander (`>30`), heartbeat (`>68`) |
| **O₂** | `0..100` | Choke (`-18/s`), Airlock (`-5/s`, `-26/s` venting), scrubber `<40%` | Online scrubber (`+3.8/s`) | `<= 0` drains `6 HP/s`; `< 45` hypoxia vignette |
| **Fatigue** | `0..100` | Sprinting (`×0.65` insomniac) | Bed (`-45`), Stim (`-35`) | `> 65` cuts speed `×0.82` & slows reticle lock |

## 2. Fractures & Splints

`throw` and wall-slam damage can inflict a **`fracture`** wound. A fracture is not fixed by gauze alone:

- **Splint (`Bandage` with `1× SCRAP`):** dresses the fracture and sets `splint = true`. Splinted fractures heal at `0.30/s` (vs `0.12/s` unsplinted) and count at `30%` weight in `woundMods` (limp, aim penalty, melee penalty).
- Without scrap, `Bandage` reports `FRACTURE NEEDS A SPLINT (1 SCRAP)`.
- A normal bandage dresses **all** wounds on the target (including splinted fractures, which keep their splint).

## 3. Cyberware Catalogue (5 Slots, 1 Implant / Slot)

| ID | Slot | Name | Effect | Sync Cost |
|---|---|---|---|---|
| `kestrel_optic` | `optic` | Kestrel Optics Mk.II | Focus lock `×0.55` · accuracy `+0.15` · wander `×0.42` | `18` |
| `vector_spine` | `spine` | Vector Spine | Move speed `+15%` · drag speed `+25%` | `22` |
| `dermal_weave` | `dermal` | Dermal Weave | Max HP `+30` · damage & bleed `-15%` | `25` |
| `cortisol_dampener` | `neural` | Cortisol Dampener | Stress gain `-35%` · steadier aim | `20` |
| `hydraulic_arm` | `limb` | Hydraulic Arm | Melee `+40%` · grapple `+2.0` · bash `+50%` · throw/shove boost | `28` |

## 4. Acquisition, Morgue Tension & Surgical Installation

1. **Starting Loadout:** `Security` starts with `kestrel_optic`; `Surgeon` starts with `cortisol_dampener` and `1× NEURO-SUPPRESSANT`. The Medbay **Morgue Drawer** `(28, 4)` holds `hydraulic_arm` and `vector_spine` in cold storage.
2. **Field Harvesting (`Examine → Harvest`):** Extracts an implant from any `downed` or `dead` subject (within `2.8 m`) into `looseCyber` (`+1.0 kg`). Surgeons extract cleanly; others take `+10` Bleed, `+10` Stress, and shed blood.
3. **Surgical Installation (`Medbay Surgical Table` `(24, 3)`):** Splices a loose implant into its slot. Non-surgeons suffer `+5` Bleed if the **Autoclave** `(28, 1)` is charged, or `+12` Bleed if unsterilised (plus `+10` Stress). Each splice consumes the Autoclave charge.
4. **Salvage vs. Ejection:** Venting a body out the Airlock permanently deletes its `cyber` and `looseCyber`. Dragging a corpse across the ship to Medbay adds `+6.0 kg` load and smears forensic `drag_streak` trails.

## 5. Neuro-Suppressant (`Y`)

Medbay Med Locker loot (`1×`). Using one (`Y`) cuts **cumulative sync drift by `25%`** and `-15` Stress. The only way to walk back from `PSYCHOSIS` without unmounting implants.

## 6. True Cumulative Sync Drift & Cyberpsychosis

Sync is separated into **baseline mount load** and **cumulative drift** so heavy augmentation genuinely escalates over a shift:

```
syncBase   = Σ CYBERWARE[id].sync
syncDrift += (0.04 + syncBase * 0.0024) * mutationRate * dt   (when syncBase > 0)
syncDrift -= 1.6 * dt                                         (when syncBase == 0)
sync       = clamp(syncBase + syncDrift, 0, 100)
```

Resting in a bunk/medbed trims `syncDrift` by `-8`; a Stim trims `-5`; a **Neuro-Suppressant trims `-25`**; unmounting an implant (`✕`) returns it to `looseCyber` and immediately drops `syncBase`.

| Sync % | State | Systemic Downsides |
|---|---|---|
| `0–44%` | `STABLE` | Nominal neural integration |
| `45–64%` | `DRIFT` | HUD & Examine vital readouts jitter `±3` |
| `65–84%` | `PSYCHOSIS` | Violet edge tint, `SYNC ECHO` phantom silhouettes, static whispers, `-0.14` accuracy (`>=70%`) |
| `85–100%` | `BERSERK` | `20%` neural misfire chance on firearm discharge (may hit nearby crew) + stress spikes |
