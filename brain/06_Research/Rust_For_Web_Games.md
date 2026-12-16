---
type: research
status: researched
updated: 2026-12-15
tags: [research, rust, wasm, engines, decision]
---

# Research — would Rust ("engine for web", etc.) be a good tool here?

> Question asked: *"what about things like Rust 'engine' for web and stuff like that? first search for stuff like this, if Rust would be a good development tool."*

## Short answer

**No — do not port this project to Rust.** The two 2D games are small systemic Canvas-2D simulations (~8.6k–15.7k lines, tens of entities, 30 Hz fixed step, tile/LOS/BFS/GOAP). They are not CPU-bound. Rust→WASM only pays off on CPU-heavy workloads (physics crowds, voxel, fluid, big procgen) and adds a toolchain, an FFI boundary and binary-size cost. Sources say the same thing from several directions: for most browser games the right answer stays JS/TS; reach for WASM *after profiling shows a real bottleneck*. [^1][^2][^3]

## What the Rust-for-web options are (2026 state)

| Layer | Option | Notes from search |
|---|---|---|
| Game engine, 2D | **macroquad** | Immediate-mode, tiny dep tree, “single-command WASM deploy”, no wasm-bindgen needed, WebGL2 only (no compute shaders / Vulkan / WebGPU), lightly maintained. Good for small 2D. [^2][^3] |
| Game engine, 3D/ECS | **Bevy** | Data-driven ECS; “early stages”, breaking change roughly every ~3 months, MSRV tracks latest stable; WASM works via wasm-bindgen/trunk; larger binaries; compile 10–15 min for release per a port report. [^3][^4] |
| 3D with editor | **Fyrox** | Scene-graph + components + editor; browser demos exist. [^3] |
| Glue | **wasm-bindgen / web-sys**, **Trunk** | How wasm talks to DOM/Canvas/WebAudio; added build step. [^2][^3] |
| Rust UI frameworks | **Leptos, Dioxus, Yew** | Lepton/Dioxus/Yew are the active ones; Leptos now “lightly maintained” per its author (May 2026); Dioxus trial-grade; Yew oldest. A TS+React baseline is still recommended unless the product is Rust-first. [^5][^6] |
| WASM without Rust | **AssemblyScript** | TypeScript-like subset; niche, small ecosystem. [^1] |
| Rust on the server | Axum/Actix/etc. | Irrelevant here — the games are 100% client-side. [^7] |

## Cost side (why not here)

- **WASM has no direct DOM access** — everything (Canvas 2D calls, WebAudio, input, localStorage) bridges through JS via wasm-bindgen; frequent small crossings can erase the compiled-code win. [^2][^5]
- **Binary size & load** — raw Bevy WASM can be tens of MB; needs `opt-level="z"/"s"`, LTO, `panic="abort"`, `strip`, wasm-opt + brotli to get to low single digits MB. [^3][^4]
- **Toolchain** — rustup wasm32 target, wasm-bindgen/trunk/wasm-pack, serve over HTTP (no file://), WebAudio needs a user gesture. [^3]
- **Rewrite risk** — one published report of porting a browser game TS→Rust/Bevy: *“if what you want is to start and finish creating a game and make it performant, do NOT port to Rust, at least not today”*; Bevy build 10–15 min, 30–50 MB wasm pre-compression, some audio perf issues, 30–70% higher frame cost in places. [^4]
- **The real bottleneck is rendering/asset loading/design, not language overhead.** [^1]

## Where Rust *could* fit later (optional, not now)

1. **Hot simulation kernel as a WASM module only** (pathfinding/LOS/acoustics at large crew counts, 11+ agents × 30 Hz) — keep React UI + Canvas renderer in TS, call `wasm-bindgen` functions. Only after a profile shows the sim is the bottleneck. Currently `npm run build` is 2 s and the games run at 30 Hz fixed step with <20 entities — no evidence of a bottleneck.
2. **The 3D prototypes** (if they're ever revived as greenfield): Bevy (ECS, 3D, WASM) or macroquad (if 2D-ish) would be legitimate engine choices — but that's the excluded family, and a new project, not a port.
3. **Rust on the server** for leaderboards/telemetry — not needed; localStorage keeps everything client-side.

If a native/desktop wrapper is ever wanted: Tauri (Rust shell) around the web build is the low-effort path, not a rewrite. [^6]

## Recommendation

**Stay TypeScript.** The unification decision is a *module-architecture* decision (HV's typed `src/game/*` spine + ported DS systems), not a language decision. Keep Rust for later exploration notes only → [[Open_Questions]] Q7 (revisit only if profiling demands).

[^1]: https://dinogame.gg/blog/best-programming-languages-browser-games/ — TypeScript is the baseline; Rust+WASM wins 2–10× on CPU-bound work; “reach for WASM only after profiling reveals a real bottleneck”.
[^2]: https://www.reddit.com/r/rust_gamedev/comments/1pc9wyv/macroquad_after_2_years_of_mostly_fulltime_rust_gamedev_the_good_the_bad_and_the_ugly/ — macroquad after 2 years: good/bad/ugly, WebGL2-only, lightly maintained.
[^3]: https://comfyengine.org/blog/rust-game-in-the-browser/ and https://www.pistack.xyz/posts/2026-09-11-rust-game-engines-bevy-fyrox-macroquad/ — shipping Rust/WASM, release profile, Bevy/Fyrox/macroquad comparison.
[^4]: https://www.reddit.com/r/rust/comments/1upwqf1/i_ported_my_browser_game_from_typescript_to_rust/ — TS→Rust/Bevy port: build times, wasm size, perf numbers, “do NOT port”.
[^5]: https://decebaldobrica.com/blog/2026-08-26-rust-frontend-enterprise-maturity — TS+React baseline, WASM↔DOM boundary, Leptos "lightly maintained" (May 2026), Dioxus/Yew status; Tauri as desktop wrapper.
[^6]: https://rs4ts.dev/19-wasm/08-yew-leptos/ — Yew vs Leptos for JS developers: hooks/vdom vs signals, Trunk build, wasm32-unknown-unknown.
[^7]: https://starterpick.com/guides/best-rust-web-starters-2026 — Rust web starters (server-side) roundup.

## Related

- [[Markdown_Brain_Obsidian]] · [[Architecture_Options]] · [[Unification_Plan]]
