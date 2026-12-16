---
id: 03-ai
title: Crew GOAP, Quick-Chat & Reactive Psychology
type: mechanics
status: consolidated (M2.11)
milestone: 2
tags: [ai, goap, quick-chat, hesitation, trait-dialogue, adaptive-learning, memory]
up: "[[00_Master_GDD]]"
links: ["[[00_Master_GDD]]", "[[02_PZ_Combat_&_Signalis_Aim]]", "[[04_Cybernetics_&_Moodles]]", "[[05_Ship_Map_&_Tooling]]", "[[07_Persons_&_Models]]", "[[08_Overhaul_Audit]]", "[[09_Perception_&_Pursuit]]"]
---

# 03 · Crew GOAP, Quick-Chat & Reactive Psychology

## 1. Ship-First Crew GOAP (`src/game/ai.ts`)

Every `0.35 s`, each conscious, unrestrained crew NPC evaluates prioritized goals:

| Pri | Goal | Preconditions | Execution |
|---|---|---|---|
| 0 | `COMPLY` | Threat visible (`<8 m`) AND `hesitation >= 0.75` | Lower weapon, yield corridor laterally, emit `[REPORT]` |
| 1 | `PLEAD` | Threat visible AND `0.52 <= hesitation < 0.75` | Freeze, hands up; Security aims (`focus` builds) but **holds fire** |
| 2 | `FIGHT` | Visible threat, low hesitation, a loaded sidearm with courage >= 0.6 OR close-range crew courage >= 0.6 | Focus-aim sidearm or swing wrench; no shots through bulkheads |
| 3 | `SURVIVE` | Threat visible AND `hesitation < 0.52` | Seal adjacent hatch if carrying scrap, else flee (`WARY` backs away facing Threat) |
| 4 | `CONTAIN` | Threat `downed`/`restrained` & not `cowardly` | Walk to Unit 07, zip-tie, haul into Airlock, step out to `(25.4, 10.5)`, cycle |
| 5 | `HEAL` | `bleed > 28` or `hp < 48` | Path to Medbay / self-bandage |
| 6 | `AID` | Ally `downed`, has bandage, safe (or `loyal`) | Path to ally, bandage & revive (`+30 HP` Surgeon / `+18 HP` base) |
| 7 | `O2_CRIT` | `scrubber.hp < 85` (`engineer` or `o2Level < 42`) | Path to Engineering scrubber, `3.6 s` repair (`1.75×` Engineer) |
| 8 | `REPAIR` | Conduit `<92%` or Reactor `<88%` (`engineer`) | Path to degraded node, restore to `100%` |
| 9 | `RALLY / PATROL` | Player `[PLEA]` rally or default shift | Move to player or rotate across enclosed room anchors |

### Trait Modifiers

- `brave`: `+0.6` grapple strength, `-20%` stress gain, rallies to player pleas, fights in melee when cornered.
- `cowardly`: flees at `10.2 m`, refuses `CONTAIN`.
- `paranoid`: `+10` baseline stress, barricades hatches on fresh memory ghosts (`confidence > 0.5`).
- `clumsy`: random `5.5 m` `CLATTER` noise when `stress > 55`.
- `surgeon`: clean cyberware extraction & installation, doubled bandage healing.
- `engineer`: `1.75×` repair and barricade speed.
- `loyal`: aids downed allies even in sight of Threat; rallies to player pleas.
- `insomniac`: `0.65×` sprint fatigue accumulation.

## 2. Per-Trait Dialogue Packs

Patrol and shelter barks are trait-voiced (`TRAIT_LINES` in `ai.ts`), e.g.:

- `brave`: *"I can handle this. Keep moving."*
- `cowardly`: *"I didn't sign up for this!"*
- `paranoid`: *"I heard it in the vents. I KNOW I did."*
- `clumsy`: *"Sorry — dropped my— never mind."*
- `loyal`: *"Nobody gets left behind on my watch."*
- `greedy`: *"That locker is mine. Back off."*
- `insomniac`: *"Sleep is for the dead. Watch the door."*
- `surgeon`: *"Hold still and let me look at that."*
- `engineer`: *"If it hums, I can fix it."*

## 3. Quick-Chat & Crew Reactivity (`1–5`, `H`)

- **Crew `order`:** Nearby crew (`<12 m`) with scrap seal an adjacent hatch.
- **Crew `plea`:** `security`, `brave`, and `loyal` crew set a `rally` goal to your position (works even while `DOWNED`!).
- **Crew `confused` (`HOLD FIRE`):** Nudges nearby crew `nonHostileScore` by `+0.14`.
- **Rogue `plea` / `status`:** `+0.30` `nonHostileScore` to nearby/seeing crew.
- **Rogue `threat`:** `+0.30` `hostileScore`.
- **Stand Down (`H`):** `3.5 s` open-palm posture; Unit 07's optic slits shift crimson → teal and add `+0.35` `nonHostileScore`.

## 4. Four-Rung Hesitation Ladder & Compliance Propagation

```
hesitation = clamp(nonHostileScore * 0.65 - hostileScore * 0.70, 0, 1)
```

- **`PANIC` (`0.00–0.29`):** Scream `[ALERT]`, sprint, barricade, or open fire.
- **`WARY` (`0.30–0.51`):** Back away while keeping eyes on Unit 07; prepare barricades.
- **`HESITATE` (`0.52–0.74`):** Freeze with hands raised; Security tracks but holds trigger.
- **`COMPLY` (`0.75–1.00`):** Holster weapon, step aside to clear the corridor. At `>= 65%` average crew compliance, the Rogue player unlocks **CEASEFIRE IN THE CORRIDOR**.

**Propagation:** a kill (`weight >= 0.85`) adds `+0.30` `hostileScore` to **all** crew ship-wide over `RADIO`; a barricade breach adds `+0.15` ship-wide. Witnesses still take the larger local hit, so one witnessed murder can flip the whole manifest from `COMPLY` to `PANIC`.

## 5. Threat AI, Adaptive Learning & Cross-Shift Memory

`PATROL → HUNT (LOS / sound / memory / vents) → BASH (barricades) → GRAB / CHOKE / THROW → CARRY (bunk or Airlock) → RETREAT (hp < 50, 28 s CD, recovers +18 HP)`.

When `aggression <= 0.65` (e.g. `MERCY` preset) and a visible crewmember stands down beyond `2.2 m`, Unit 07 pauses in a curious, non-hostile observation stance.

With **Adaptive Learning** enabled, Unit 07 keeps a **sliding window of 3** adaptations — a fresh tactic displaces the oldest, announced over telemetry:

1. `FAVOURED_SHELTER` — room heatmap `> 52`; biases patrols toward high-occupancy compartments.
2. `BREACH_DOCTRINE` — after smashing `2` barricades; `×0.72` bash cooldown.
3. `BALLISTIC_WEAVE` — after enduring `2` gunshots; lateral sine-weave on approach.

**Cross-shift memory (`localStorage`):** each crew NPC accumulates `trust`, `kills`, and `shifts`. Next run they start with `nonHostileScore = trust × 0.15` and `hostileScore = kills × 0.2`. The title screen shows a **CREW REMEMBERS YOU** panel; `Examine` shows a crew dossier line.

## M2.6 — Social Crew AI (`src/game/social.ts`)

- **Courage utility (`combatScore`, 0–1):** crew stand and fight when the score reaches `0.6` and the threat is within `4.2 m`. Inputs: allies in sight (`+0.13` each, up to 3), health, a loaded weapon (`+0.18`), `brave` (`+0.2`), `loyal` with a downed ally nearby (`+0.25`), `cowardly` (`−0.3`), stress, hesitation, unsplinted fractures (`−0.15`), and a wounded Unit 07 (`+0.1`). Alone and unarmed, a non-cowardly crewmate flees; with two or three allies beside them, the same crewmate stands.
- **Rescue (`rescue` state):** a non-cowardly crewmate who sees a downed ally more than 9 m from Unit 07 walks over, picks them up in their arms, and carries them to the nearest bed at `0.8×` speed. On arrival they tuck the ally in. If Unit 07 comes within `6 m`, they drop the ally and flee.
- **Search (`search` state):** a `loyal` crewmate or the surgeon who lost sight of a colleague 8–35 s ago goes to their last known position, says so over local comms, then waits 35 s before searching again.
- **Mourning:** the first time a crewmate sees a colleague's corpse, they gain 12 stress, call out, and become more hostile to Unit 07 if she is known nearby. This happens once per corpse.

## M2.7 — Smarter Crew Tactics & Unit 07's Gentleness

- **Dwell hysteresis:** a fear or fight reaction (`flee`, `plead`, `comply`, `fight`, `barricade`, `hide`, `rescue`, `search`) holds for about 1.2 s before the crewmate can calm down. This stops the flip-flop between panic and patrol when Unit 07 steps in and out of sight.
- **Cover search (`findCoverTile`):** cowardly and paranoid crew in `PANIC` or `WARY` look for the nearest tile within 6 tiles that Unit 07 cannot see. They score tiles by distance from her, distance from them, and whether a prop is beside them. Hiding stops while she stays within 9 m and hasn't spotted them. If she walks past without seeing them, that counts as a non-hostile act.
- **Buddy system:** `loyal` crew stay within 3.2 tiles of a living ally within 12 tiles, rather than patrolling alone.
- **Unit 07 mourns:** the first time she sees a fallen crewmate within 5 m, she pauses for 3 s with open hands and says something. Each body is mourned once. The pause counts as a non-hostile act.
- **Unit 07 escorts:** while a crewmate is being carried to bed, she walks 6.8–8.2 m behind the carrier, keeping out of the 6 m drop range so the carrier keeps going. Aggression of 1.6 or higher switches the escort off.

## M2.8 — Crew Autonomy, Blame & Threat Persistence

- **Crew can finish the shift (R1).** When the player is out of action (down / unconscious / dead / ejected) or Unit 07 is contained, `brave`/`loyal`/`engineer`/`security` crew head to the Bridge console, arm the shuttle, then hold the Bridge. The launch countdown is now crew-wide (`updateLaunch`), so the player is not load-bearing for the `escape` ending.
- **Airlock crew interlock (R2).** `airlockInitiatorId` records who started a cycle. An NPC-initiated cycle aborts if a living crewmate is in the chamber. Player-initiated cycles are untouched — deliberately ejecting a colleague remains a choice.
- **Surgeon harvest & morgue (R3).** The surgeon AI takes an implant off a found corpse into their pouch, then hauls the body to the Medbay drawer via the shared `storeInMorgue` verb. Delivery is sticky (not interrupted by search), and navigation targets the walkable tile beside the drawer.
- **Friendly-fire blame (R4).** Crew shooting crew raises the shooter's `crewDistrust` and `friendlyFire` count; the victim and a witness speak up. At `crewDistrust >= 0.6` an armed colleague is treated as a hazard and others back away. Blame is surfaced in `Examine`.
- **Threat room sweep (R5).** With no visual, fresh ghost, or sound, Unit 07 sweeps up to three anchors of the last-known compartment for ~9 s before patrolling, so hiding is never a permanent free pass.
- **Cover cache (R6).** `findCoverTile` results are cached per compartment for 1.5 s, shared by every cowardly/paranoid NPC in that room.

See [[08_Overhaul_Audit]] for the full audit, the two latent bugs found during verification, and the regression results.

## M2.9 - Evidence-Driven Perception

- Visual ghosts vanish immediately when an observer sees their remembered tile empty; Unit 07 retains a separate confirmed sighting for a finite sweep.
- Acoustic signals travel through attenuated bulkheads and share one `eventId` across direct listeners and one-hop radio relays. Hearing never creates a visual ghost.
- Verified contact is radioed once per continuous sighting, with a five-second re-report cooldown. Calm contact reports do not count as attacks; a radio position visibly empty is discarded.
- Crew investigate a reported position, not an entity's hidden live coordinates. A doctor stabilizes a visible casualty first; others carry, while a stale memory only leads them to the last-seen tile.
- Security will not fire without line of sight. Zip-ties require a visually confirmed subject, armed colleagues are avoided only when seen, and surgeons drop a body when Unit 07 closes in.
- Unit 07 follows a heard position until it is checked, searches a disproven sighting once, then returns to patrol without replaying the same sweep.

See [[09_Perception_&_Pursuit]] for data contracts and deterministic test scenarios.


## M2.10 - Comms Relay in the AI

- Engineer crew take a `work` goal (`goalId "comms"`) whenever `ShipState.comms.hp < 60`: path to the Bridge relay mast, spend a `3.6 s` channel at engineer rate, restore `100`.
- `reportContact()` returns silently when the relay is dead (`comms.hp <= 20`). When degraded (`<= 60`), it reaches only crew within `12` tiles. One-hop radio relays (`relaySignal`) require a healthy relay (`> 60`) and also check range.
- Hearing, local speech, barks, and PA are unaffected. `say()` downgrades RADIO log lines to LOCAL while the relay is dead, so the log never shows a message that could not be transmitted. The player's crew quick-chat gives static.
- See [[09_Perception_&_Pursuit]] section 8 for the numeric contract and tests.


## M2.11 - Watch/Rest Schedule

- Waking crew accrue fatigue slowly (`0.008/s`, plus `0.06/s` during repairs; `insomniac` multiplies accumulation by `0.55`). At fatigue `>= 72`, or when their duty window ends, they ask `scheduleRest` for a bunk.
- Bunks and medbeds are reserved via `ship.bunkReservations[propId] = { entityId, until }`. `assignBunk` rotates starting slots, never grants a live reservation to another worker, and expires stale slots by time, death, or ejection only. `releaseBunk` runs on wake, down/unconscious/grab, death, and state exit.
- `dutyUntil` starts at the *start of the window*, not on arrival, but `actCrew(rest)` only recovers once the worker reaches the bunk. Current rest windows are checked before scheduling a new one, so repeated GOAP evaluations cannot extend sleep forever. If the bunk route is unreachable, the reservation is abandoned and duty resumes after a short delay.
- Rest lasts `26 s` normally or `42 s` at high fatigue, cuts fatigue by `38`, stress by `18`, then switches to `watch`. Watchers hold the Bridge and resume patrol after 55 seconds.
- Threat perception still runs during rest. A visible non-calm threat wakes a security officer into `fight` (or `comply` if their hesitation has reached COMPLY). Rescue, containment, self-triage, hazards, and critical O₂ (`< 42%`) outrank rest; normal maintenance may follow the window.
- Regressions: `CREW REST & BUNK RESERVATION` and `BUNK RESERVATION EXCLUSIVITY` in `scripts/ai-regression.ts` (rest timer expiry, fatigue/stress recovery, reservation release, and no two workers sharing a live bunk).
