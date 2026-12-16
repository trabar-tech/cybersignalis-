# DEAD SHIFT // KESTREL-9 — Enhancement Roadmap
**Post-overhaul build plan** · single-file target: `index.html` (~8,400 lines) · companion to the M1+M2 vertical slice

---

## Ground rules

1. **One numbered item = one milestone.** Milestones are delivered in order of player-facing impact, not code convenience.
2. **No milestone is "done" on the turn it is written.** Each gets a build turn, then a consolidation turn (edge cases, save-compat, `#selftest` coverage, re-read of touched regions).
3. **Determinism & save-compat are contract terms.** Any new world state must be JSON-safe, added to `snapshotRun()` / `restoreWorld()` / `validSnapshot()`, and must not advance during attract mode.
4. **Fair-play line holds.** Crew never get wallhacks; the Rogue never reads player intent. All new sensing goes through `canSee`, `emitSound`, or the `knownCrew` ledger.
5. **The ship is the weapon, the crew are the story.** Every feature must either deepen the LOCK-07 / restoration / pod loop, or make the six NPCs feel like people with stakes.

---

## MILESTONE 1 — Deeper NPC Social & Tactical AI  *(highest impact)*

### 1.1 Coordinated airlock trapping
Crew currently cuff a disabled LSTR-R9 but leave the ejection to the player. Spec: when the Unit is **down** (disabled or cuffed), a qualified crew member (SEC / brave / engineer, not cowardly) adopts an `eject_rogue` GOAP goal:
`approach → start_drag → walk into LOCK-07 chamber (41,23) → drop → return to console (38,22) → cycle_lock (channeled, calls beginCycle) → flee`.
- The plan aborts cleanly if the Unit reboots mid-drag (existing drag-release logic), if the inner threshold is obstructed (`beginCycle` refusal), or if the chamber is not room 6 at cycle time.
- Radio callouts announce the attempt so the player-crew can help — or the player-Rogue can dread it.
- **Integration:** `planCrewGOAP` (goal + 6 acts), `finishCrewAction` (`cycle_lock` branch), `start_drag` executor (role-aware radio).
- **Acceptance:** `#selftest` plan-shape check; manual: disable the Unit with focused fire, watch SEC drag it within ~65s (150s cuffed).

### 1.2 Task reservation / de-duplication
Lightweight `W.claims` blackboard: `key → {by, t, ttl}`. Keys: `node:<id>`, `ally:<id>`, `rogue`, `console`, `cont:<fid>`.
- `claimFree / claimTask / clearClaims`; claims released on death, ejection, goal change, or TTL expiry.
- Wired into goal selection: second engineer takes the *other* broken node; second medic takes the *other* casualty; only one crew drags the Unit; only one runs the relay.
- **Integration:** `buildWorld`, `snapshotRun`, `restoreWorld`, `killEntity`, `ejectEntity`, `planCrewGOAP`.
- **Acceptance:** two-claim test in `#selftest`; no visible NPC clumping on one console/node.

### 1.3 Container scavenging by NPCs
Crew open *unlocked* lockers/crates/drawers when safe (`band ≠ HOSTILE`, not mid-threat) and missing supplies: medics without bandages, guns without reserve ammo, engineers without scrap.
- New `scavenge` goal → `goto` + `loot_container` channel. One item per visit, need-based filter.
- **Protected categories:** `key` (nav_key is crew-player-critical), `cyber`, `suit`. Weapons only for SEC/brave and only if unarmed; ammo only if it matches a carried gun.
- **Integration:** `planCrewGOAP`, `finishCrewAction` (`loot_container` branch, reuses `mkItem`), respects container claim key.
- **Acceptance:** strip an NPC's bandages, observe a locker search within ~30s; Officer Locker's keycard is never taken.

### 1.4 Door-slamming & ambush/stalking
- **Crew (this pass):** fleeing/hiding/regrouping NPCs slam non-pressure doors 1.3+ tiles behind them (`walkAlong` + `thruDoor` tracking). Buys seconds, breaks LOS, feeds the Rogue's sound model.
- **Rogue (next pass):** a `stalk` state — when prey is unaware (no live `mem` of the Rogue, low alert), LSTR-R9 crouches, moves at 0.5× speed, emits quieter footsteps, and only lunges inside 4m. Telegraphed by a dimmed optic so a watchful player can still react.
- **Acceptance:** watch a flee path leave closed doors; as crew, hear *quieter* footsteps before a stalk ambush.

### 1.5 Watch-mate relationships, morale & item hand-off
- `friendId` pairs already exist; upgrade to **asymmetric affinity** (one side depends more), **grief persistence** (stress floor 35 for 120s after partner death; vengeful `defend` bias +25 utility for the grieving), and partner-aware fleeing (prefer hide spots near the partner).
- **Item hand-off:** `[E] GIVE <item>` prompt toward a visible willing ally (trust > −20): bandages, ammo, scrap, medkits. Receiver auto-equips/uses per need. Radio acknowledgement.
- **Acceptance:** kill one of a pair in front of the other → observe grief line + aggression shift; hand a bandage to a bleeding NPC via prompt.

**Milestone 1 turn plan:** T1 = 1.1 + 1.2 + 1.3 + door-slam (1.4a) · T2 = stalk (1.4b) + 1.5 + consolidation/selftest for the whole milestone.

---

## MILESTONE 2 — Rogue-Player Role Depth

### 2.1 Sensory asymmetry
- **Directional sound-bearing arc**, properly isometric-projected: off-screen footsteps/repairs/gunfire paint a decaying red wedge toward the source on the deck plane (exists as minimap tick + crude cone; upgrade to world-projected arc with intensity ∝ `1 − cost/radius`).
- **Heat-trail / scent decay:** fresh blood decals and recently-walked crew leave a 20s fading trail visible *only* to the Rogue (drawn under fog as ember dots). Pursuit becomes tracking, not teleporting to last-seen.
- **Acceptance:** with comms down, locate a repairing engineer purely by bearing + trail.

### 2.2 Cradle repair & Persona mirror
- Rogue player can **field-patch at the shattered Containment Cradle** (channeled 6s, loud, +40 chassis HP, −15 Persona Drift) — the Unit's "medbay", with narrative weight: it is returning to the cage that held it.
- **Per-NPC intent readout:** when within 6m of a crew member, a small diegetic bar (their `intent` −100..100) renders above *their* head, so the Rogue player can literally watch mercy or betrayal land.
- **Acceptance:** lower posture near a cowering NPC, watch the bar fall past RESTRAINED threshold; hear them radio the shift in belief.

### 2.3 Locker ripping
- Rogue player `[E] RIP OPEN` on any locker/crate: 1.2s channel, very loud, destroys `hide` capability of that fixture, forces any occupant out (stun 1s), scatters contents as floor items.
- Counterweight: ripping alerts the whole sector (`ALERT` sound kind) and spikes every witness's intent +25.
- **Acceptance:** flush a hiding NPC as Rogue; as crew, hear the rip from two rooms away.

---

## MILESTONE 3 — Combat, Physics & Environmental Interactivity

### 3.1 Door-jamming & tactical traps
- **Thrown bodies jam closing doors** (corpse on threshold blocks `openT` for 6–10s, then can be dragged clear).
- **Shock puddles:** shooting/overloading the Power Conduit below 30% spawns a 3-tile arc zone for 8s — damages + stuns anyone (Rogue included, double damage to synthetics) standing in it.
- **Manual door locking:** `[E] LOCK` on a closed door (needs wrench) — distinct from barricades: locked doors can't be auto-opened by NPCs, cost the Rogue 2 swings; unlockable from either side with wrench.
- **Acceptance:** throw a body into D-CRG as it closes; lock a door and watch NPCs reroute.

### 3.2 Cover & melee depth
- **Half-cover:** crates/tables/mess grant −35% hit chance to shots crossing their tile (rayShot checks solidGrid at midpoint), and crouching behind them breaks the Rogue's lock-on.
- **Heavy vs quick melee:** hold LMB 0.4s+ for a heavy swing (×1.8 dmg, ×2 windup, breaks guard/stagger), tap for quick. Rogue gets the same grammar — its heavy is the door-breaker.
- **Live-pin restraints:** mag-cuffs usable while *holding* a struggling target (channeled 2.5s, contest vs grappleStrength), not only downed ones.
- **Acceptance:** win a cuffs-vs-struggle QTE; shoot an NPC behind a crate and see rounds spark off it.

### 3.3 Weapon swapping hotkey
- `4`/`5` (or `Q` when not grabbing) cycles equipped weapon from a bottom strip showing all carried weapons + ammo pips, no drawer.
- **Acceptance:** pistol→wrench→pistol in under a second while strafing.

---

## MILESTONE 4 — Atmosphere, Lighting & Performance

### 4.1 Offscreen-cached static deck layer
- Pre-render floors, stencils, and unlit wall shells to a world-sized offscreen canvas per visibility recompute; per-frame cost drops to dynamic entities/doors/fog only. Target: stable 60fps at 4× on a 1440p high-DPI display.
- **Acceptance:** frame-time overlay (debug key) shows <8ms render at 4×.

### 4.2 Power-critical strobe & dynamic shadows
- `PWR < 25%`: corridor light pools flicker on a seeded per-room curve; rotating crimson beacon wash in Engineering; vignette already pulses — sync its rhythm to the beacon.
- **Directional shadow blobs** cast away from the three dynamic light sources (flares, muzzle flashes, beacon) — cheap ellipse offset, big dread payoff.
- **Acceptance:** kill power, stand in the spine, watch shadows swing as a flare burns.

### 4.3 Spatialized Web Audio
- `StereoPannerNode` on every `SFX.play` call with a world position: pan = screen-space X offset from player, clamped ±0.8; volume already distance-scaled.
- Footsteps behind you stay center; a shriek from starboard maintenance pans hard right.
- **Acceptance:** headphones test — locate a creaking room without the minimap.

---

## MILESTONE 5 — Code Consolidation

### 5.1 Verbose-region pass
- The file carries duplicate-guard debris from iterative edits (e.g., overlapping prompt builders, two `self_band` heal paths, repeated `aim.aiming=false` cleanups). One dedicated pass to fold duplicates, normalize helper names (`nearNodeFixture` vs `FIXTURES_NEAR_NODE` is already merged — audit for more), and re-verify every `edit_file` scar.
- **Acceptance:** `grep` shows exactly one definition per helper; line count drops 4–7% with zero behavior change (diff-reviewed via `#selftest` before/after).

### 5.2 ViewAdapter snapshot contract
- Formalize `buildViewModel(W)`: rendering receives a shallow-frozen view (perceived entities, doors-with-memory, rings, floats, route, mark). `IsoViewAdapter.render` must stop mutating (`INPUT.hover` computation moves to `simulate`/input pass; `RND.cos` cosmetic rolls move to a dedicated cosmetic PRNG so saves never desync).
- Keeps the documented M3+ first-person adapter swap honest.
- **Acceptance:** two runs from the same save produce byte-identical sim state after 600 ticks regardless of render load.

---

## Turn ledger (honest accounting)

| Turn | Scope | Status |
|---|---|---|
| T1 (this one) | Roadmap doc · M1.1 coordinated ejection · M1.2 claims blackboard · M1.3 scavenging · M1.4a door-slam + selftest | **delivered below** |
| T2 | M1.4b Rogue stalk · M1.5 watch-mates/grief/item hand-off · M1 consolidation & re-verification | **build delivered; consolidation pending** |
| T3 | M2 (2.1–2.3) build | pending |
| T4 | M2 consolidation + M3.1–3.2 build | pending |
| T5 | M3.3 + M3 consolidation | pending |
| T6 | M4.1–4.3 build | pending |
| T7 | M4 consolidation + M5.1 | pending |
| T8 | M5.2 + final full-suite re-verification | pending |

A milestone may consume more turns than listed — if consolidation surfaces real defects, that gets its own turn rather than being folded in optimistically.

---

## Cross-cutting risks

- **GOAP budget:** claims + 3 new goals add planner nodes; `goapSolve` is already back-chain-pruned and capped at 80 iterations — re-verify no NPC plans >4 steps deep under ALERT 3.
- **Save versioning:** `W.claims` added to v2 snapshots; old saves missing it default to `{}` (already tolerant). If M3 adds door `locked` state, bump to v3 with migration.
- **Radio spam:** ejection/scavenge/slam all emit radio lines; existing `radioCd` 3.2s + ALERT forcing keeps it readable — monitor during T2 consolidation.
- **Determinism:** all new randomness uses `RND.ai()/RND.world()/RND.combat()`; the M5.2 cosmetic PRNG split is prerequisite for the "identical sim state" acceptance test.
