---
id: 07_Social_Tactical_Overhaul
title: Overhaul III — Social, Tactical & Systemic Depth
type: overhaul-register
status: in-progress
version: 0.1.0
updated: 2026-04-14
tags: [overhaul, ai, npc, rogue, audio, performance, milestones]
---

# Overhaul III — Social, Tactical & Systemic Depth

> **Purpose.** Consolidate the human/PZ×SIGNALIS overhaul into a deeper simulation. Each numbered
> item below is its own milestone. One milestone per pass; each pass ends with a re-check of the
> whole file before the next starts. Status is updated in this table as work lands.

## Status board

| # | Milestone | Status |
|---:|---|---|
| 1 | Task reservation / de-dup blackboard | Implemented; browser test pending |
| 2 | Container scavenging by NPCs | Implemented; browser test pending |
| 3 | Door-slamming by fleeing crew | Implemented; browser test pending |
| 4 | Rogue stalking / quiet approach | Implemented; browser test pending |
| 5 | Coordinated airlock trapping by crew | Implemented this pass; browser test pending |
| 6 | Watch-mate relationships, grief & morale | Implemented this pass; browser test pending |
| 7 | Item hand-off (give bandage/ammo to ally) | Next |
| 8 | Rogue sensory asymmetry: bearing arc + blood scent | Queued |
| 9 | Cradle field-repair + Rogue-side intent readout | Queued |
| 10 | Rogue rips lockers to flush hiding crew | Queued |
| 11 | Door jamming + overloaded-conduit shock pools | Queued |
| 12 | Cover accuracy, heavy/quick melee, cuff-while-pinning | Queued |
| 13 | Weapon swap hotkey without opening drawer | **Done earlier (J/K)** — verify only |
| 14 | Offscreen static deck cache | Queued |
| 15 | Power-critical strobe + flare/muzzle directional shadows | Queued |
| 16 | Spatialised Web Audio | **Done earlier** (stereo pan from player facing) — verify only |
| 17 | ViewAdapter snapshot contract + formatting consolidation | Queued |

---

## 1. Task reservation / de-duplication blackboard

**Problem.** `planCrewGOAP` picks the same broken node, the same casualty, or the same door for
every NPC who plans in the same window. Two engineers walk to one conduit; two helpers chase one
body.

**Design.** A single shared blackboard on the world: `W.claims[key] = { by: entityId, t }`.
Keys are namespaced facts, never entity references:

- `node:<id>` — a crew member owns the repair of that system node.
- `aid:<entityId>` — a crew member owns treating / dragging / rescuing that casualty.
- `door:<id>` — a crew member owns barricading that door.
- `scav:<fixtureId>` — a crew member is searching that container.

Rules:
- A claim is valid only while the owner exists, is alive, not downed, not the player, and the
  claim is younger than 25 s. Invalid claims are deleted on read.
- `planCrewGOAP` releases all of its own claims at the top, then re-claims the targets of the goal
  it actually selected. Because the planner runs atomically, this is race-free.
- Filtering happens at target-selection time, not after a plan exists, so an NPC never walks
  toward a task someone else owns.
- Claims live in the checkpoint; on load stale ones self-expire.

**Acceptance.** Two engineers in range of one broken node: only one receives a `repair` goal; the
second falls through to the next-best goal. Killing or downing the owner frees the claim on the
next planner tick. Released or expired claims never block a task.

**Status.** Implemented. `claimOwner/claimTask/releaseClaims`, integrated into `planCrewGOAP`. Browser validation pending.

---

## 2. Container scavenging by NPCs

**Problem.** Crew only pick up floor items via `maybeCrewPickup`. A locker full of bandages and
ammo next to a bleeding engineer stays closed forever unless the player opens it.

**Design.** `maybeCrewScavenge(e)` is called from the same `tick % 9` hook as pickup logic,
guarded by `resupplyAllowed(e)` (safe, not aiming, not fleeing, not cowering, not carrying).
An NPC starts a 2.2 s channel (`action = "scavenge"`, `actData = { fid }`) on a nearby
locker/crate with wanted supplies. An engineer with a repair goal but no wrench uses the GOAP
`resupply_tool` goal (`goto -> scavenge`) to reach a container holding a wrench; only after
acquiring one will they select `repair`. The container is reserved through `scav:<fid>`.

Wants are identical to pickup logic (security/brave take an unwanted gun; anyone takes ammo only
for a gun they hold; medics/wounded take bandages, medkits, splints; engineers take wrench/scrap;
unarmoured crew take a worn suit; security takes restraints). `nav_key` and every other
`cat === "key"` item are **never** taken. The channel is interrupted by the existing HOSTILE
interrupt branch; on completion the locker is marked `searched` and only wanted items are
withdrawn.

**Acceptance.** An engineer with no wrench walks to the tool locker, channels, and ends with the
wrench; `nav_key` remains in the locker. A crew member on the run from LSTR-R9 does not start a
search.

**Status.** Implemented. `maybeCrewScavenge`, `resupply_tool`, `finishCrewAction("scavenge")`,
`claims["scav:*"]` and opt-in `#selftest`. Browser validation pending.

---

## 3. Door-slamming by fleeing crew

**Problem.** `walkAlong` opens doors and sets a 1.8–4.0 s auto-close. A fleeing NPC leaves a
door hanging open behind them, gifting the Rogue a free pursuit lane.

**Design.** When the NPC opening the door is in `goal === "flee"`, set `closeT = 0.28`. The
existing `updateShip` close test already waits for `!doorOccupied(d)`, so the door slams the
instant the runner clears the threshold. Paranoid crew keep the old 1.8 s pause; everyone else
keeps 4.0 s.

**Acceptance.** Crew member with `goal="flee"` crosses `D-ENG`; within a few hundredths of a
second of clearing the leaf the door is `closed` again and emits its close sound.

**Status.** Implemented. One-line change in `walkAlong`. Browser validation pending.

---

## 4. Rogue stalking / quiet approach

**Problem.** The Rogue AI always moves at patrol/march speed and emits full heavy footsteps, so
stealth is purely geometric — it cannot sneak up on an unaware crew member.

**Design.** `e.stalking` is cleared at the top of every `updateRogueAI` tick and set while the
Rogue patrols or investigates a sound. While stalking:

- move speed drops to ~0.46× (patrol) / timed quiet approach while investigating;
- footstep emission drops to loudness 13 / radius 3.4 instead of 28 / 6.2;
- posture is `lowered = true`, which already maps to the muted green optic and the crew restraint
  cue if seen (the AI does not set the player's crouch flag).

The moment prey is actually visible the existing pursuit branch runs and the Rogue lunges at
combat speed. Stalking is therefore "quiet until contact", not a permanent nerf.

**Acceptance.** Unaware crew standing 6 tiles from a patrolling Rogue hear no heavy steps; the
Rogue closes roughly half as fast as before. Once a crew member is in the cone, the Rogue
accelerates to normal chase speed and emits normal footstep volume.

**Status.** Implemented (flag + speeds + footstep audio + posture). Browser validation pending.

---

## 5. Coordinated airlock trapping by crew (implemented this pass)

**Problem.** Crew can cuff a disabled Rogue but only the player ever drags it to LOCK-07 and runs
the cycle. The trap is a player-only verb despite the AI knowing about `down` targets.

**Design.** A witness must directly see the disabled Rogue at most 13 tiles away. A two-role
containment operation is registered on `W.containment` with the witness as dragger and the
nearest reachable radio/face-to-face helper as operator. If no second crew is available,
the dragger can work the console alone. Roles are claimed under `aid:<rogueId>` and
`door:D-IN7`; claims are refreshed every tick and released after completion/abort.

```ts
type Containment = {
  draggerId: EntityId;
  operatorId: EntityId;
  rogueId: EntityId;
  phase: "secure" | "carry" | "release" | "withdraw" | "cycle";
  elapsed: number;
  phaseT: number;
};
```

**Runtime sequence.** The dragger reaches the incapacitated chassis and applies mag-cuffs if
carried, giving it at least 150 s before reboot. Without cuffs, it aborts if fewer than 24 s
remain. The dragger uses the same leash physics as the player to carry the body through the
inner threshold into LOCK-07, releases it inside, then walks back outside. The operator stands
at the cargo-side console until both the dragger has withdrawn and the inner threshold is
clear; `beginCycle(operator)` drives the same interlock/suction as player use. A living crew
member inside the chamber blocks cycling. Loss of a teammate, a reboot, a blocked path, or a
vented chamber aborts and clears links/claims. The operation survives a checkpoint round trip.

**Acceptance.** Disable LSTR-R9 in Cargo with two alert crew alive; within ~30 s the body is
inside the chamber, the console is used, and the run ends in `ejectRogue` with no player input.
If it wakes or a crewmate enters the lock, no cycle starts.

**Status.** `beginCrewContainment`, `runCrewContainment`, `stopCrewContainment`, checkpoint
integration and two opt-in `#selftest` cases are implemented. A simulation-level watchdog
clears orphaned operations (both crew incapacitated), and an abort cooldown prevents repeated
"reboot imminent" attempts flooding the radio. **Not verified in a browser.**
This remains subject to a live play-through and a re-check of actual path/door timing before
the milestone can be marked accepted.

---

## 6. Watch-mate relationships, grief and morale (implemented this pass)

**Problem.** Deaths were global events. No NPC had a relationship worth avenging.

**Design as built.**

- Roster pairs: VASQUEZ↔ITO, OKAFOR↔MBEKI, SORENSEN↔HADDAD, and OKAFOR↔KOWALSKI (pre-dead —
  Okafor starts the shift already mourning at `grief 0.3`). Bonds resolve by name to ids in
  `buildWorld`; `mates` is deleted after resolution, `mateIds` persists on the entity (and so
  round-trips through checkpoints for free).
- `killEntity`: a surviving mate gains `+0.85` grief if they saw the death (`canSee` at the
  moment of death), `+0.6` if they only hear it later; stress spikes, a forced radio line fires
  (`"No— ITO! NO!"` vs `"...I'm still here."`), and the journal records the loss.
- `ejectEntity`: mates of a crew member blown out gain `+0.7` grief with their own line.
- `updateNeeds`: grief decays at `0.0011/s` toward a permanent `0.12` scar floor while any mate
  stays dead/ejected; stress floor `30·grief (+12·grief for cowards)`; morale derived as
  `100 − 62·grief − 0.18·stress + 0.22·trust`.
- `updateCrewAI` derives `vengeful` (grief>0.5, not cowardly, and SEC/brave/armed/grief>0.85)
  and `broken` (grief>0.5, not vengeful, and cowardly/CIV/MED). Grievers speak on a 40–70 s
  timer, lines split by vengeful/broken/quiet.
- `planCrewGOAP`: vengeful crew join `defend` without being SEC/brave (+22 utility), `rescue`
  ranks +14 while mourning, a new `hunt` goal sends mourners to the last known threat position,
  and broken crew get −28 on repair/rest/patrol/investigate/respond/group/resupply so they
  withdraw instead of working. `resupplyAllowed` also rejects the broken.
- Examine shows `Grieving <name>. Morale: VENGEFUL/BROKEN/SHAKEN/HOLDING.`; the manifest drawer
  adds a GRIEVING/VENGEFUL/BROKEN tag per crew member.
- End states `ejectRogue / killRogue / restore` ease all survivors' grief ×0.4 — the debrief
  implies closure without saying it.

**Acceptance.** Witnessing a mate die leaves the survivor above the stress floor for minutes;
a grieving civilian never fights (withdraws), a grieving armed security officer holds ground;
OKAFOR begins the shift pre-grieving KOWALSKI, visible in examine/manifest.

**Status.** Implemented with an opt-in `#selftest` case covering bond resolution, pre-grief,
witnessed-death spike, stress floor, morale, vengeful hunt and broken withdrawal.
**Not verified in a browser.**

---

## 7. Item hand-off (next)

**Problem.** Crew `trust` exists and the player can heal allies, but cannot arm or resupply them.

**Design.** In `computePrompts`, when a living human ally is within ~1.8 tiles, offer
`[G] GIVE <item> TO <name>` choosing the most useful transferable item (bandage/medkit/splint if
wounded, ammo for their weapon, restraints for security, scrap for engineers). `G` prefers the
give chip when present, otherwise falls back to `cmdDrag`. A 1.1 s channel moves the item into
the recipient's inventory and adds +15 trust.

**Acceptance.** Giving a wounded medic a bandage removes it from the player and transfers trust;
giving ammo to Okafor increases his `ammo_9` count; the nav keycard is never offered.

---

## 8. Rogue sensory asymmetry (queued)

**Problem.** As the Rogue, sound is only a mode of the existing ripple and blood decals are
purely cosmetic.

**Design.** A projected bearing arc: for the loudest recent off-screen noise, draw an arc segment
on the isometric ground around the player facing the estimated origin, width proportional to
uncertainty (the same error already used for sound ripples). Add a short-lived scent/heat trail:
each fresh `ichor` or `blood` decal gets `freshT`; while fresh, render a pulsing marker only for
the Rogue player; it decays to a forensic stain after ~20 s.

**Acceptance.** Gunfire 12 tiles away produces a visible arc in the correct screen direction, not
a map marker. Fresh blood shows a dim violet sheen for the Rogue and nothing for crew.

---

## 9. Cradle repair and Rogue-side intent mirror (queued)

**Problem.** The Rogue player has no downtime sustain, and no numeric feedback on per-NPC belief.

**Design.** `[E]` on the broken containment cradle starts a noisy 6 s patch channel that restores
chassis HP proportionally and cannot run above 80% integrity. While within 4 tiles of a living
crew member, draw a compact intent bar above them (colour per band, tick marks for hysteria).

**Acceptance.** Rogue at 60 HP patches at the cradle to ≤80 HP in 6 s, loud enough to be heard as
`impact`; bars appear only for crew the Rogue can see.

---

## 10. Rogue rips lockers to flush hiding crew (queued)

**Problem.** Only the AI Rogue inspects `hidingKnown`. A Rogue player has no way to open a locker.

**Design.** `[E]` on a `hide` fixture while Rogue: 1.5 s rip; if occupied, eject the occupant
(staggered, no immediate damage) and add +wary/hostile intent for witnesses. If empty, the
fixture is left open and useless to hide in.

**Acceptance.** Hiding crew in a locker next to the Rogue player get pulled out after 1.5 s; the
existing "feign blindness" cues are unaffected when the Rogue does not rip.

---

## 11. Door jamming and overloaded-conduit shock pools (queued)

**Design.** Manual `[B]` on a door with a living or dead body in its threshold jams the door
(blocks closing, collision change) until the body is dragged clear. Shooting the power conduit
switches lightning arc into a 2-tile shock pool for 4 s, damaging and stunning any character in
it (powered only). Both are small additions on the existing `W.flags`/event model.

**Acceptance.** A body under a closing door keeps it open; two pistol rounds on the conduit make
a 4 s pool that stuns a passing crew member and never breaches walls.

---

## 12. Cover, melee depth and restraints on living targets (queued)

**Design.** Cover: before `fireGun` resolves, raycast from shooter to target; if it crosses a tile
with a `crate`/`mess` fixture, apply a hit-quality/accuracy penalty and a "COVER" float. Melee:
hold versus tap to choose a heavy swing (1.25× wind-up for 1.5× damage, more stamina) or a quick
jab. Restraints: `useItem` with mag-cuffs on a `heldById` target applies a 1.2 s channel that
downgrades the target to `down` + cuffed without needing them to be unconscious first.

**Acceptance.** A target behind a crate is measurably harder to hit; a heavy swing leaves the
actor visibly stunned for its recovery; a pinned awake crew member can be cuffed.

---

## 13. Weapon swap hotkey (verify only)

`J`/`K` already swap and stow through `updatePlayerChannel`. Remaining: confirm the prompt "SWAP"
is present regardless of the drawer being open and document the keys in the guide image.

---

## 14. Offscreen static deck cache (queued)

**Problem.** Every frame re-draws all visible floors, floor decals and wall bases.

**Design.** Render the non-animated parts of each room's floor (tile colour, grout, vents, static
stencils) into an offscreen canvas per room, rebuild on resize or explored-tile change, and blit
the cached floor before dynamic lighting. Target: no measurable per-frame draw regression at
1×, visible headroom at 4×.

---

## 15. Power-critical strobe and directional shadows (queued)

**Design.** When `PWR < 25%`, pulse a low-frequency crimson vignette (in addition to the existing
`lowPwr` flag text) and modulate room floor tint. Extend `glowAt` to also stamp a directional
elliptical shadow opposite the light source for flares and muzzle flashes.

---

## 16. Spatialised Web Audio (verify only)

Already `emitSound` passes a computed pan (`sin(angle to source relative to facing)`) into
`SFX.play(kind, vol, pan)` which uses `StereoPannerNode`. Remaining: confirm AI `emitSound` calls
without an explicit source still pan correctly.

---

## 17. ViewAdapter snapshot contract and consolidation (queued)

`IsoViewAdapter.render` still reads `W` directly and mutates `INPUT.hover`. Define
`buildViewModel(W)` returning a frozen snapshot (visible entities, floor extras, noise arcs, memory
ghosts) so renderer functions receive plain data. Also normalise the file's verbose regions
(repeated `if/else` blocks around `updateCombat`), verify line count against the ~8,200 range,
and check the duplicated control text in setup/guide still matches the real key map.

---

## Process rules

1. Each milestone is implemented in one pass, then the pass ends with a full read-back of the
   touched regions plus the self-test suite. If a claim or test cannot be verified, it is reported
   as unfinished rather than marked done.
2. No milestone may remove or bypass the existing strict-LOS, per-observer memory, or sound
   propagation rules. AI only learns from perception or radio reports.
3. Milestones 5 and 6 are implemented but require runtime validation. Milestone 7 (item
   hand-off `[G] give`) is next. Do not mark 5 or 6 accepted until the browser self-tests and a
   live play-through succeed; grief tuning (decay rate, utility deltas) is the likeliest place
   to need adjustment after real observation.
