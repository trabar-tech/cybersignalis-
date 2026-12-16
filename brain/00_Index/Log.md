---
type: log
status: append-only
updated: 2026-12-15
tags: [log, chronology]
---

# Log — append-only

> One entry per work session/turn. Newest at the bottom. Greppable heading format: `## [YYYY-MM-DD] <kind> | <title>`.

## [2026-12-15] ingest | repo inspected — six zips, two 2D games + 3D family
- Read `README.md`, listed all 6 zips (each pair = two different builds — not duplicates).
- `sci-fi-survival-game-architecture*.zip` → two single-file Three.js **3D first-person** prototypes (HULL-09, Vesper) → out of scope per user.

## [2026-12-15] ingest | extracted all six archives → `raw/`
- Mapping (via `tools/extract.sh`): `dead-shift/build-a` ← `systemic-sci-fi-survival-design.zip`; `dead-shift/build-b` ← `…design (1).zip`; `hollow-vessel/m2.9` ← `systemic-sci-fi-survival-game (1).zip`; `hollow-vessel/m3.0` ← `…game.zip`; `3d-family/hull-09` ← `sci-fi-survival-game-architecture.zip`; `3d-family/vesper` ← `…architecture (1).zip`.
- Checksums recorded in [[Archive_Manifest]].

## [2026-12-15] analysis | lineage + feature matrix written
- Dead Shift A vs B = divergent forks (A: stance verbs/slamDoor/containment state machine/scavenge/claimOwner; B: giveItem/grief-affinity/vault-overclock-stash/eject_rogue) → union needed. [[Lineage]]
- HV m2.9 → m3.0 sequential (m3.0 = 11 vault docs, duty shifts, +6 ai-regression tests). [[HOLLOW_VESSEL]]
- Wrote [[Game_DNA]], [[Dead_Shift]], [[ThreeD_Family]], [[Feature_Matrix]], [[Deltas]], [[API_Map_HOLLOW_VESSEL]], [[API_Map_Dead_Shift]], [[Glossary]].

## [2026-12-15] gate | measured HOLLOW VESSEL m3.0 from a clean copy
- `npm ci` ✅ · `tsc --noEmit` ✅ · `npm run build` ✅ (889.32 kB single-file) · `ai-regression.ts` ✅ 24 PASS + ALL PASS · `simtest.ts` ⚠️ 23 PASS then crash `require is not defined` @ line 620 (also 657/899/952). [[Test_Gates]]
- `node --check` OK on all 4 single-file builds. Dead Shift `#selftest` not run (browser-only).

## [2026-12-15] research | .md brain, Rust-for-web, agent environment
- [[Markdown_Brain_Obsidian]] — Karpathy LLM-wiki pattern (raw/wiki/schema, index+log, wikilinks, immutable raw). Mapped onto `raw/` + `brain/` + `AGENTS.md`.
- [[Rust_For_Web_Games]] — not CPU-bound → stay TypeScript; Rust/WASM cost list; revisit only if profiled.
- [[Agent_Environment_Design]] — checkpoints, HANDOFF, citations, frozen plan, escape valves.

## [2026-12-15] setup | brain built
- Created `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `tools/extract.sh`, `tools/verify.sh`; vault under `brain/` (renamed from `vault/` to avoid colliding with the games' own `vault/` docs in `raw/`).
- Wrote [[index]], [[HANDOFF]], [[Unification_Plan]], [[Architecture_Options]], [[Decision_Log]], [[Open_Questions]].
- Status: waiting on user "go" + answers to Q1–Q5. No game code written yet.

## [2026-12-15] gate | tools/verify.sh executed end-to-end
- tsc PASS · ai-regression ALL PASS · build 889.32 kB · simtest known crash @620 · node --check OK ×4. `tools/extract.sh` re-run skips existing `raw/` and prints checksums matching [[Archive_Manifest]].
- Fixed counts in notes: 42 `Math.random()` in HV `src/game` (not 41); HV crew Contain branch is `ai.ts:447` (`state="eject"`, `goalId="airlock"`), not a goal named CONTAIN.
- `brain/` made an Obsidian vault (`.obsidian/app.json`, short wikilinks).

## [2026-12-15] phase 0 | working copy `game/` + simtest fixed + test scripts
- User answered all Q1–Q8 with defaults ("defaults are fine, go!") → D8 in [[Decision_Log]].
- `game/` = file-for-file copy of `raw/hollow-vessel/m3.0/` (D7: the working project lives at repo-root `game/`, not `src/`, because the Vite project brings its own `src/`). `diff -rq raw/hollow-vessel/m3.0 game` clean at copy time. `raw/` untouched.
- `game/scripts/simtest.ts`: 4× `require()` → static imports (`startDrag` in engine import; `updateAdaptiveLearning` in ai import; `fireSidearm as m28Fire`, `startAirlockCycle as m28Cycle` in sim import). `require(` count → 0.
- `game/`: `npm ci` ✅; `tsx` 4.23.16 pinned devDep; scripts `typecheck` (`tsc --noEmit`), `test:ai`, `test:sim`.
- Gates: typecheck 0 · ai-regression 24 PASS + ALL PASS · simtest **exit 0, 41 `: PASS`, 6 suite banners, ends "M2.8 SYSTEM SUITES PASSED"** · build 889.32 kB.
- `tools/verify.sh` rewritten to run in `game/`; later step 4 added for `scripts/determinism.test.ts`.

## [2026-12-15] phase 1 | seeded RNG + snapshot save + determinism tests
- New `game/src/game/rng.ts`: FNV-1a `hashSeed` + `mulberry32` (ported from DS build-a ~1113), `createRng(seed)` → `Rng` (`next/int/range/pick/chance/state/restoreState`), `DEFAULT_SEED = "PALE-HORSE-01"`. `state()` returns unsigned (`>>> 0`) so snapshots fingerprint stably across restore.
- `types.ts`: `GameOptions.seed?: string`; `Game.rng: Rng`.
- All 42 sim `Math.random()` in `src/game/*.ts` replaced with `g.rng` (ai.ts 10, engine.ts 14 + createGame 6, sim.ts 9+`safestRoom`, person.ts 2 via `inflictWound(..., rng)` / `rollPart(..., rng)`, social.ts `dutyStationRoom(g, e)`); `rand()` helper removed from engine/sim imports (kept in `catalog.ts` for the cosmetic examine jitter only). Cosmetic-only `Math.random` deliberately kept: audio.ts:100 (noise buffer), camera.ts:141 + render.ts:139–140 (screen-shake jitter), examine.ts:73 (optical-scan jitter, commented).
- New `game/src/game/save.ts`: `SAVE_KEY="hollow_vessel_save_v1"`, `SAVE_VERSION=1`, `snapshotRun(g)` (JSON-cloned Game minus `map`/`rng`, plus `seed`/`rngState`/`savedAt`), `validSnapshot(s)`, `restoreWorld(g, s)` (rewinds `g.rng` to snapshot position), `saveRun/loadRunSnapshot/clearSavedRun/hasSavedRun/loadGameFromSnapshot(create)`.
- UI wiring: TitleScreen **CONTINUE SHIFT** (shows player · time · seed) + DISCARD SAVED SHIFT; PauseMenu **SAVE & QUIT**; App `continueGame`; `setEnding()` calls `clearSavedRun()` (no resuming a finished run).
- New `game/scripts/determinism.test.ts` + `npm run test:det`: 8 checks — same seed → identical state after 600 ticks; default seed reproducible + distinct seeds diverge; RNG primitives; snapshot→restore→identical + lockstep continuation; JSON-safety; `validSnapshot` rejects 10 malformed shapes; `localStorage` round-trip under `hollow_vessel_save_v1`; 1500-tick long-run determinism.
- **`tools/verify.sh` end-to-end: exit 0** — typecheck PASS · ai-regression ALL PASS · simtest PASS (41 PASS, 6 banners) · test:det ALL 8 PASS + "DETERMINISM & SNAPSHOT SUITES PASSED" · build 892.53 kB (gzip 438.40) · node --check ×4 OK.
- Stop at **review point 2** (end of Phase 1). Phase 2 not started.

## [2026-12-16] phase 2.1 | stance & weapon verbs (P2.1) ported from Dead Shift
- Door state machine first (HV `Door` had none): `Door.open/openT/closeT/hp` (DOOR_HP 140), runtime clones in `Game.doors` (save/restore-safe); `doorPassable` (openT>0.58 || hp≤0), `doorOccupied`, `runtimeDoorAt` in `ship.ts`. Closed hatches block `isBlocked`/`isCircleBlocked`/`isBlockedForSight`/`lineOfSight`/`castRay` via optional `doors` params; `findPath` still plans through them (movers auto-open).
- `updateDoors` (sim.ts) ported from DS 2601–2611 with one refinement: occupancy only defers a **scheduled** auto-close (`closeT>0`, retry 0.25s) — manual closes and slams are never re-opened by a body in the threshold (DS's global "occupied→open" undoes slams). Auto-close scheduling in `followGoal` only fires when a mover actually opens a closed hatch (flee 0.28s / else 4s) — zero drift on always-open hatches.
- Verbs (engine.ts, DS 3597–3633): `doQuickSwap` (0.45s channel, `WorkKind "swap"`), `doStowWeapon` (0.35s, `"stow"`, to empty slot), `doToggleProne` (Z), `doToggleWalk` (L), `doTackle` (I; running start, stamina −25, cd 2.4s, lunge 6.4 tiles/s via `updateTackles`; impact dmg 13/18, stun 1.1/1.5, crew target stamina<35 → `downT=32`, hp floored 15; wall ram self-dmg 5 + stun .5), `doSlamDoor` (O + sprint: close, hp−6, `stats.slams`, threshold ≤0.85 takes 8 + stun 1.1 + kb; radius 9 "DOOR SLAM"), `doToggleDoor` (O gentle), `doDoorAction` (O context). Keys avoid HV collisions (DS `p/l/j/k/f` → HV `z/l/j/k/i`): free-letters pool z,j,k,l,i,o,u.
- Stun/knockdown: new `stunT`/`downT` fields (NOT `downed` = incapacitated); gates in `updatePlayer` (downT early-out; movement guard +stun) and `updateEntity` (both factions); wake = prone clear + stress +22 (crew). `speedOf`: prone ×0.28, walkMode ×0.64, stun ×0.45, downT = 0; `canSprint` excludes prone/walk/stun/down, stamina>8, fatigue<88, leg wound ≥45 unsplinted.
- Stealth in `canSeePoint` (single sight entry, +optional `target`): observer prone ×0.82, target prone ×0.5 player / ×0.58 NPC. 46 `canSee` callers untouched.
- Footsteps (HV player was silent): `moveEntity` cadence + DS loudN/radN (prone 1.2 / walk 2.3 / sprint 7.8 / stand 3.8, threat 1.5/2.8/9.5/6.2), player label "FOOTSTEP" actionable at strength ≥0.42 only (NPC "BOOTS" stays ambience so no AI-test drift); steps excluded from crew stress.
- `thruDoor` flee-slam (build-b 2100–2134): fleeing entities mark `thruDoorId/thruDoorT=3` when crossing a hatch and slam it behind them once clear (dist>1.3, unoccupied, not airlock).
- Render: `drawEntityModel` prone includes `e.prone || downT>0`; entity depth .38 prone; hatch frames draw from `g.doors` (open/closed + hp); FOV `castRay` door-aware. `contextPrompt` shows O SLAM/CLOSE/OPEN before the E barricade prompt; hatch examine shows HATCH hp + open/closed.
- `stats.slams`/`stats.tackles`; SfxKind +`slam`/`tackle`/`door`; `WorkKind` +`swap`/`stow`; ActionBar chips J SWAP+ / K STOW / Z PRONE / L WALK / I TACKLE / O SLAM-DOOR.
- simtest +6 parity cases (DS selftests 8426–8458): PRONE STEALTH · TACKLE (incl. monster-never-downs + crew knockdown) · DOOR SLAM · QUICK SWAP & STOW · STANCE SPEED · DOOR MACHINE (block movement+sight, crew auto-open, auto-close).
- **`tools/verify.sh` exit 0** — typecheck · ai-regression 24 PASS (zero drift) · simtest **47 PASS / 7 banners** · test:det 8/8 · build 901.75 kB (gzip 440.95) · node --check ×4.
- Stops at **review point 3** (end of P2.1). Next: P2.2 claims blackboard.

## [2026-12-16] phase 2.2 | claims blackboard (P2.2) ported from Dead Shift
- `Game.claims: Record<string, Claim>` (`Claim = {by,t,ttl}`, namespaced facts only, JSON-safe — snapshots carry it free). API ported from build-b 4822–4825 into `sim.ts`: `claimFree(g,e,key)` (unclaimed | self-held | TTL lapsed), `claimTask(g,e,key,ttl=30)`, `clearClaims(g,e)`. Key namespaces per plan (union A∪B): `node:*`, `aid:*`, `door:*`, `scav:*`, `rogue:*` (aid merges B's `ally:`; scav covers B's `cont:` + corpse salvage; rogue id-namespaced).
- Release points: `killEntity` (death — also covers live ejection, which routes through `killEntity` at engine updateEject) + DS-B replan rule (5083): `decideCrew` drops stale claims each re-plan (after the committed-state early-returns, before the picking cascade) and every adoption re-registers via `claimTask` at the pick site.
- Wired into decideCrew target picking: containment eject/restrain (`rogue:<threat.id>`, ttl 90 — one handler per downed Unit), rescue/aid + downedCrew (`aid:<id>`, ttl 60 — one rescuer per victim, merges rescueCandidate + the bandage pick), ship-system repairs (`node:scrubber|comms|<conduitId>|reactor`, ttl 60 — one engineer per node), corpse salvage/harvest (`scav:<id>`, ttl 60), hatch barricade picks both decide sites + actCrew's worked door (`door:<id>`, ttl 30 — actCrew falls back to flee if the door is claimed elsewhere).
- simtest +4 (DS-B selftest 8559–8574 parity): CLAIMS BLACKBOARD PRIMITIVES (TTL/self-free/release) · CLAIMS COOPERATIVE CONTAINMENT (3 crew contend, ≤1 handler ever, claim holder = handler) · CLAIMS NODE REPAIR EXCLUSIVITY · CLAIMS CASUALTY EXCLUSIVITY (tick-sampled max-helper ≤ 1).
- **`tools/verify.sh` exit 0** — typecheck · ai-regression 24 PASS (zero drift; ELEVEN-HAND stress 28.8s) · simtest **51 PASS / 8 banners** · test:det 8/8 (snapshots now round-trip `claims`) · build 902.43 kB (gzip 441.21) · node --check ×4.
- Stops at **review point** after P2.2. Next: P2.3 (per [[Unification_Plan]]).

## [2026-12-16] phase 2.3 | NPC scavenging & protected categories (P2.3) ported from Dead Shift
- `Game.loot: Record<string, Partial<Record<LootKey, number>>>` — remaining container contents (locker/crate), seeded at createGame from `lootTableFor(prop)` (catalog.ts: medlocker bandages 2 / stims 1 / ties 1 / neuro 1; toollocker scrap 3 / ties 1; locker bandages 1 / scrap 2 / stims 1; crate scrap 2 / bandages 1). Player `interactProp` loot() refactored to grant what's left (scarcity formula unchanged — zero drift when untouched).
- `npcWants` (sim.ts; B wantSupply 4907–4912 + A wants 4754): bandages at zero stock if medic | hp<80 | bleed>5; stims/neuro if medic; scrap if engineer; ties if security. `takeContainerLoot` (B loot_container 5406–5435): takes ALL units of wanted categories only, zeroes them, leaves the rest for the player (`g.looted` only when empty); guard `LOOT_CATEGORY` + `PROTECTED_LOOT_CATEGORIES` — `key`/`cyber`/`suit` never taken; weaponlocker special: security/brave + unarmed only → pistol + `max(2, round(4/scarce))` ammo, `g.looted` (B 5419–5431).
- decideCrew `scavengeCandidate` (locker|crate|weaponlocker within 11, wanted contents, unclaimed) + `scav:<id>` ttl 25 claim + 40% quick-chat via `g.rng.chance(0.4)` gated by quickChatCd (B 5092–5097); actCrew `scavenge`: walk to `loot:<id>`, 1.8s `workRate` channel (B dur), `takeContainerLoot` at completion; claim closes A's dangling-claim hole (A never cleared `scav:<fid>`).
- simtest P2.3 ×4: SCAVENGE & PARTIAL LOOT (needy surgeon restocks medlocker bandages/stims/neuro, leaves ties for the player; claim seen) · SCAVENGE EXCLUSIVITY (3 needy crew, 1 container, ≤1 scavenger tick-sampled) · PROTECTED GEAR HOLDS (non-SEC won't sign out sidearm; morgue cyber untouched) · SECURITY SIDEARM SIGN-OUT (positive control).
- **`tools/verify.sh` exit 0** — typecheck · ai-regression 24 PASS (ELEVEN-HAND stress 33.3s) · simtest **55 PASS / 9 banners** · test:det 8/8 (loot JSON-safe) · build 905.25 kB (gzip 442.22) · node --check ×4.
- Gotchas: `"crew-0".charCodeAt(6)` is NaN (6 chars — spread by array index); x-only NaN in `tileAt` silently returns `undefined` (`string[NaN]` never throws) and NaN `dist` fails every `d < range` candidate filter → tests assert-pass trivially; `morgueStorage` starts with 2 implants (engine.ts:360) — assert content-equality, not length; `| tail` masks exit codes (simtest `process.exit(1)`) — verify.sh is authoritative.
- Stops at **review point** after P2.3. Next: P2.4 bonds & grief.
