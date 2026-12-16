// ─── HOLLOW VESSEL · seeded deterministic RNG ────────────────────────────────
// mulberry32 + FNV-1a hash, ported from the Dead Shift single-file build
// (raw/dead-shift/build-a/index.html ~1113 `hashSeed`/`mulberry32`).
// The whole simulation draws from one `Rng` on the Game (`g.rng`) so that a
// given seed reproduces identical runs, and snapshots can restore the exact
// stream position via `state()` / `restoreState()`.
//
// Deliberately NOT seeded: purely cosmetic noise in audio.ts (white-noise
// buffer), camera.ts / render.ts (screen-shake jitter). Those never feed back
// into simulation state.

export interface RngState {
  /** current 32-bit state of the mulberry32 generator */
  state: number;
}

export interface Rng {
  /** float in [0, 1) */
  next(): number;
  /** integer in [0, n) */
  int(n: number): number;
  /** float in [a, b) */
  range(a: number, b: number): number;
  /** pick one item of a non-empty array */
  pick<T>(arr: readonly T[]): T;
  /** chance roll: true with probability p */
  chance(p: number): boolean;
  /** serialize the generator's internal position (for save/restore) */
  state(): RngState;
  /** rewind/bump the generator to a previously serialized position */
  restoreState(s: RngState): void;
}

/** FNV-1a 32-bit string hash → uint32 seed. */
export function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32 — small fast deterministic PRNG returning floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Creates a seeded Rng with a serializable position for save/restore. */
export function createRng(seed: string): Rng {
  let a = hashSeed(seed) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n: number) => Math.floor(next() * n),
    range: (lo: number, hi: number) => lo + next() * (hi - lo),
    pick: <T,>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)],
    chance: (p: number) => next() < p,
    state: (): RngState => ({ state: a >>> 0 }),
    restoreState: (s: RngState) => {
      a = s.state >>> 0;
    },
  };
}

/** Default seed used when GameOptions.seed is omitted (fixed → reproducible default). */
export const DEFAULT_SEED = "PALE-HORSE-01";
