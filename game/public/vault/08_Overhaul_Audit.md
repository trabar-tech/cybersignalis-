---
id: 08-overhaul-audit
title: Overhaul Audit & M2.8 (Implemented)
type: planning
status: implemented (M2.8)
milestone: 2
tags: [audit, roadmap, crew-autonomy, blame, sweep, performance]
up: "[[00_Master_GDD]]"
links: ["[[03_AI_GOAP_&_Reactions]]", "[[07_Persons_&_Models]]", "[[05_Ship_Map_&_Tooling]]"]
---

# 08 · Overhaul Audit & M2.8 Plan

> A code audit of everything still running on player-only assumptions or omniscient data. Each finding below was reworked, not just documented.

## 1. Audit Findings

| # | Finding | Severity | Why it matters |
|---|---|---|---|
| F1 | **Only the player can win the shift.** `shuttleReady` is set by player interaction only, and the `escape` launch countdown runs in `updatePlayer` exclusively. Crew NPCs never arm the shuttle or hold the Bridge. | High | Violates pillar 4 (*the crew is a system, not a crowd*). If the player dies, the shift can only end in `death`/`all_hands_lost`. |
| F2 | **Airlock has no crew interlock.** `updateEject` vents *every* occupant. An NPC who starts a cycle can walk a living colleague into the chamber and murder them with no decision ever made. | High | Crew killing crew by accident breaks the containment fantasy; the player's deliberate ejection must stay available. |
| F3 | **Surgeon ignores corpses.** Harvesting and the morgue drawer are player-only verbs. The surgeon AI has no harvest or body-storage goal at all. | Medium | The morgue-vs-eject tension (vault `[[04_Cybernetics_&_Moodles]]`) never happens without the player. |
| F4 | **Friendly fire is socially free.** Crew shooting crew costs the victim HP and stress and nothing else. No blame, no demand to lower the weapon, no consequences for the shooter. | Medium | SS13-flavour examine/comms was built for exactly this and is unused. |
| F5 | **Threat gives up instantly on a lost target.** With no visual, no fresh ghost, and no sound, Unit 07 patrols a random room. No room sweep, so hiding in cover is risk-free forever. | Medium | Undermines the *Alien: Isolation* pursuit loop the vault promises. |
| F6 | **`findCoverTile` is unbounded.** 13×13 tiles × a LOS ray each, per cowardly/paranoid NPC, every 0.35 s think tick. | Low | Correct but wasteful; would scale badly at 11 crew. |
| F7 | **Crew containment used live data.** The `CONTAIN` goal read `threat.pos` directly even when Unit 07 was out of sight. | Fixed in M2.8 | Same class of omniscience already removed from flee/hide/rescue. |
| F8 | **`downedAllyNear` used live positions.** Courage scoring could "see" wounded allies through walls. | Fixed in M2.8 | Courage now uses sight or a fresh memory ghost. |

## 2. M2.8 Reworks

### R1 — Crew can complete the shift (F1)
- New crew goals `arm` and `hold`: `brave`/`loyal`/`engineer`/`security` crew head to the Bridge console when the ship is restored or Unit 07 is contained/dead/ejected, arm the shuttle, then hold the Bridge.
- The launch countdown moved out of `updatePlayer` into `updateLaunch`, which counts **any** living crew on the Bridge. The player is no longer load-bearing for the ending.
- `triggeredEndings` still prevents re-triggering, so `KEEP PLAYING` remains safe.

### R2 — Airlock crew interlock (F2)
- `Game.airlockInitiatorId` records who started the cycle.
- If the initiator is a **crew NPC** and a living crew occupant is inside, the cycle aborts with a comms warning. Player-initiated cycles are untouched, so deliberately ejecting a colleague remains a choice.

### R3 — Surgeon harvests and stores bodies (F3)
- `storeInMorgue(g, carrier, body)` extracted from the player's `doInteract` path so AI shares one implementation.
- New crew goals `harvest` (take an implant from a found corpse) and `morgue` (drag the corpse to the drawer and store it), gated on being a surgeon, no nearby threat, and the corpse still having implants.

### R4 — Friendly-fire blame (F4)
- `Entity.friendlyFire` counts crew hit by this entity's gunfire; `Entity.crewDistrust` is raised by witnesses.
- Victims and witnesses speak (`[ORDER: weapon safe!]`). At `crewDistrust >= 0.6` armed crew are treated as a hazard: other crew back away from them in `decideCrew`.
- Blame shows up in `Examine` ("Drawn on colleagues: N").

### R5 — Threat room sweep (F5)
- When Unit 07 has no visual, no fresh ghost, and no acoustic clue, she sweeps the last-known room: up to three anchor points over ~9 s, then gives up. `Entity.sweepUntil` / `sweepPoints` / `sweepIndex`.

### R6 — Cover cache (F6)
- `Game.coverCache` stores the best cover tile per compartment for 1.5 s, so several cowards in one room share a single search.

## 3. Verification Plan

New suites in `scripts/simtest.ts`:
1. `CREW AUTONOMY ESCAPE` — with the player down and the ship restored, a crew NPC arms the shuttle and the shift still ends in `escape`.
2. `AIRLOCK CREW INTERLOCK` — an NPC-started cycle with a living crew occupant aborts; a player-started cycle still vents.
3. `SURGEON HARVEST & MORGUE` — a surgeon NPC takes an implant from a corpse and stores the body in the drawer.
4. `FRIENDLY FIRE BLAME` — a crew gunshot on a colleague raises the shooter's `crewDistrust`, and the victim backs away.
5. `THREAT ROOM SWEEP` — Unit 07 sweeps the last-known room before patrolling elsewhere.

All existing suites must still pass, including `BRIDGE ESCAPE & NO-LOOP TEST` and `HERMETIC AIRLOCK & ENDLESS CONTINUE TEST`.

## 4. Implementation Notes & Bugs Found During Verification

Two latent bugs surfaced while writing the M2.8 regression suites and were fixed as part of the rework:

- **`salvageCorpse` could never find a corpse.** It called `nearestEntity` with the default `includeDead = false`, so dead donors were filtered out before the implant check ran. Now passes `includeDead = true`.
- **Morgue delivery was interruptible.** The `search` goal (loyal/surgeon looking for a missing colleague) kept hijacking the surgeon mid-haul, so the body never reached the drawer. Added a sticky guard: while `state === "morgue"` and the corpse is still un-stored, `decideCrew` returns early.
- **`morgueDrawer()` targeted a solid tile.** It returned the drawer's own blocked tile, so `followGoal` could never arrive. Now returns the walkable tile beside the drawer.

Design refinements made while verifying:

- The crew-abandon trigger (`shouldAbandon`) is **player-state based**, not ship-state based: crew save themselves when the player is down/unconscious/dead/ejected, or when Unit 07 is already contained. This keeps the `restored` and `containment` endings player-driven while still letting crew finish an `escape` on their own.
- The harvested implant goes into the **surgeon's pouch** (`looseCyber`); the emptied corpse is what gets filed in the morgue. Morgue cold-storage is therefore for bodies you choose *not* to harvest in the field.

## 5. Verification Result

`scripts/simtest.ts` — **47 checks, 0 failures**, across M2.5 / M2.6 / M2.7 / M2.8 suites plus the original 16. `npx tsc --noEmit` clean; `npm run build` succeeds.
