---
type: comparison
status: proposed
updated: 2026-12-15
tags: [architecture, options, unification, decision]
---

# Architecture Options — how the two 2D games can be united

> Three honest options, then the recommendation. Decision recorded in [[Decision_Log]] D1 (status: proposed, awaits user "go"). See also [[Rust_For_Web_Games]].

## Option 1 — HOLLOW VESSEL spine + port Dead Shift systems (recommended)

Take the tested, typed React/Vite/TS project (`raw/hollow-vessel/m3.0/`) as the codebase, then port Dead Shift's content/simulation breadth into it as typed modules. Dead Shift's single-file code is never edited; it is harvested function by function (list in [[Deltas]]).

- **Pros:** type-checked gate; modular acyclic `src/game/*`; existing 24+23 scripted tests; in-game vault browser; single-file build works; duty shifts, vents, 12-crew scale already there; every DS system has a clear home module.
- **Cons:** a real port effort (map regen, snapshot save, seeded RNG, stance verbs, social layer); HV has 41 unseeded `Math.random()` calls and no mid-run save — must add those first.
- **Effort:** medium-high, but fully decomposable into checkpoints and testable at each one.

## Option 2 — Dead Shift single-file base + port HOLLOW VESSEL modules

Extend `raw/dead-shift/build-a` (union with B) — biggest content base already in one file.

- **Pros:** 46×32 map, 19 rooms, 11 endings, save/restore, seeded runs, 30-min shift already there; most systems already working.
- **Cons:** 8.6k-line single file with no types, no module boundaries, no build step (one giant IIFE), tests only in `#selftest`; porting TS modules back into vanilla JS loses the type safety; merges A and B become hand-surgery on the same file.
- **Effort:** high risk of a worse codebase; only wins if speed of content > maintainability.

## Option 3 — Fresh common core ("engine") + two front-ends

Extract shared sim into a new package (`sim-core`: world, perception, GOAP, needs, combat) and rebuild each game's UI/render on top.

- **Pros:** cleanest conceptually; could host the 3D prototypes too.
- **Cons:** rewrite of two working games; throws away working tests/UI; the 3D family is excluded anyway; classic over-engineering. Recent "spec-driven" practice warns against big-bang rewrites in favour of vertical slices. [^1]

## Also considered: Rust / WASM rewrite — rejected

See [[Rust_For_Web_Games]] for the evidence. Not CPU-bound; the cost (toolchain, FFI for Canvas/WebAudio, binary size, rewrite) has no matching payoff. Stay TypeScript.

## Recommendation

**Option 1**, phased as in [[Unification_Plan]]:

1. **Phase 0** hygiene: fix `simtest.ts` `require()` crash; vault lint; define test scripts.
2. **Phase 1** determinism & persistence: seeded RNG (`rng.ts`), snapshot save/restore (`save.ts`) — pure infrastructure, testable with current game.
3. **Phase 2** port DS systems into existing HV hull (verbs/stance, claims, scavenging, bonds, hand-off, stalk, vault/overclock/stash, pod, shift timer, endings merge, roster merge).
4. **Phase 3** large hull (Kestrel-9 46×32, 19 rooms) as blueprint #2 via the M3.1 Multi-Hull runner — so Pale Horse stays the small default and the big ship is content.
5. **Phase 4** consolidate UI/screens/vault; decide what to do with the original Dead Shift builds (keep as reference in `raw/`).

## Review points (stop and confirm with the user)

- After Phase 0 (tests green).
- After Phase 1 (determinism + save proven with tests).
- After Phase 2 (feature matrix parity: every A/B item either ported or explicitly deferred).
- Before Phase 3 (map scale decision: replace Pale Horse vs add second hull).
- Before any change to `AGENTS.md` rules or the `raw/` boundary.

[^1]: https://dev.to/hannody/spec-driven-development-with-ai-agents-constitutions-checkpoints-and-handoffs-2o8l — checkpoints, avoid unreviewable diffs.

## Related

- [[Unification_Plan]] · [[Deltas]] · [[Decision_Log]]
