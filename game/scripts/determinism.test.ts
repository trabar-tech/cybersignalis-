// ─── HOLLOW VESSEL · determinism & snapshot gates (Phase 1) ──────────────────
// Proves:
//   1. same seed + same inputs → byte-identical simulation state after N ticks
//   2. a different seed → a different RNG stream (and state)
//   3. snapshotRun → restoreWorld into a fresh game → identical state, and the
//      restored game keeps stepping identically to the original afterwards
//   4. validSnapshot rejects malformed/hostile snapshots
//   5. saveRun/loadRunSnapshot round-trips through localStorage under SAVE_KEY
//
// Run with:  npm run test:det   (tsx scripts/determinism.test.ts)

import assert from "node:assert/strict";
import {
  createGame,
  doAttack,
  doGrab,
  doInteract,
  doShove,
  doThrow,
  doThrowLure,
  getPlayer,
  stepGame,
  togglePause,
  useBandage,
} from "../src/game/engine";
import {
  SAVE_KEY,
  SAVE_VERSION,
  loadRunSnapshot,
  restoreWorld,
  saveRun,
  snapshotRun,
  validSnapshot,
  clearSavedRun,
} from "../src/game/save";
import { DEFAULT_SEED, createRng, hashSeed } from "../src/game/rng";
import type { Game, GameOptions } from "../src/game/types";

const BASE: GameOptions = {
  role: "security",
  npcCount: 5,
  aggression: 1,
  mutation: 1,
  traitSpread: 1,
  scarcity: 1,
  darkness: true,
  adaptiveLearning: true,
};

let failures = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`${name}: PASS`);
  } catch (err) {
    failures++;
    console.log(`${name}: FAIL — ${(err as Error).message}`);
  }
}

/** Canonical JSON of the simulation state (snapshot data + RNG stream position). */
function stateFingerprint(g: Game): string {
  const snap = snapshotRun(g);
  return JSON.stringify({ data: snap.data, seed: snap.seed, rngState: snap.rngState });
}

/** Drive a game with a deterministic scripted input sequence for `ticks` ticks. */
function drive(g: Game, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    if (i % 90 === 0) doAttack(g);
    if (i % 120 === 0) doShove(g);
    if (i % 150 === 0) doGrab(g);
    if (i % 210 === 0) doThrow(g);
    if (i % 240 === 0) doThrowLure(g);
    if (i % 160 === 0) doInteract(g);
    if (i % 300 === 0) useBandage(g);
    if (i === 200) togglePause(g);
    if (i === 203) togglePause(g);
    stepGame(g, 1 / 30);
    g.sfxQueue.length = 0;
    if (g.ending) break;
  }
}

// ─── 1. same seed → identical run ────────────────────────────────────────────
check("SAME SEED → IDENTICAL STATE AFTER 600 TICKS", () => {
  const a = createGame({ ...BASE, seed: "TEST-SEED-A" });
  const b = createGame({ ...BASE, seed: "TEST-SEED-A" });
  drive(a, 600);
  drive(b, 600);
  assert.equal(
    stateFingerprint(a),
    stateFingerprint(b),
    "two runs of the same seed diverged"
  );
  assert.ok(a.time > 5, `expected the run to advance (t=${a.time})`);
  assert.ok(getPlayer(a), "player must exist");
});

// ─── 2. default seed is stable & explicit seeds differ ───────────────────────
check("DEFAULT SEED + DISTINCT SEEDS", () => {
  const d1 = createGame(BASE);
  const d2 = createGame({ ...BASE });
  assert.equal(d1.config.seed, DEFAULT_SEED, "default seed must be used when omitted");
  drive(d1, 240);
  drive(d2, 240);
  assert.equal(stateFingerprint(d1), stateFingerprint(d2), "default seed must be reproducible");

  const x = createGame({ ...BASE, seed: "TEST-SEED-A" });
  const y = createGame({ ...BASE, seed: "TEST-SEED-B" });
  assert.notEqual(x.rng.state().state, y.rng.state().state, "distinct seeds must differ from tick 0");
  drive(x, 240);
  drive(y, 240);
  assert.notEqual(
    x.rng.state().state,
    y.rng.state().state,
    "distinct seeds must diverge in RNG stream"
  );
  assert.notEqual(stateFingerprint(x), stateFingerprint(y), "distinct seeds should produce distinct runs");
});

// ─── 3. rng primitives ───────────────────────────────────────────────────────
check("RNG PRIMITIVES (range/int/pick/chance/state)", () => {
  assert.equal(hashSeed("abc"), hashSeed("abc"));
  assert.notEqual(hashSeed("abc"), hashSeed("abd"));
  const r1 = createRng("abc");
  const r2 = createRng("abc");
  for (let i = 0; i < 50; i++) {
    const v = r1.next();
    assert.ok(v >= 0 && v < 1, `next() out of range: ${v}`);
    assert.equal(v, r2.next(), "same seed must give same draws");
  }
  const r3 = createRng("abc");
  const saved = r3.state();
  const first = r3.next();
  r3.restoreState(saved);
  assert.equal(r3.next(), first, "restoreState must reproduce the next draw");
  const r4 = createRng("zz");
  for (let i = 0; i < 100; i++) {
    const n = r4.int(7);
    assert.ok(Number.isInteger(n) && n >= 0 && n < 7, `int(7) out of range: ${n}`);
  }
  assert.ok(["a", "b", "c"].includes(r4.pick(["a", "b", "c"])));
  const r5 = createRng("chance");
  let trues = 0;
  for (let i = 0; i < 2000; i++) if (r5.chance(0.3)) trues++;
  assert.ok(trues > 450 && trues < 750, `chance(0.3) frequency off: ${trues}/2000`);
});

// ─── 4. snapshot → restore → identical, and continues identically ────────────
check("SNAPSHOT → RESTORE → IDENTICAL STATE", () => {
  const a = createGame({ ...BASE, seed: "SNAP-SEED" });
  drive(a, 420);
  const snap = snapshotRun(a);
  assert.ok(validSnapshot(snap), "a real snapshot must validate");
  assert.equal(snap.version, SAVE_VERSION);
  assert.ok(!("map" in snap.data), "static map must not be serialized");
  assert.ok(!("rng" in snap.data), "live Rng object must not be serialized");

  // Fresh game (different config on purpose to prove restore overwrites everything)
  const b = createGame({ ...BASE, role: "engineer", npcCount: 3, seed: "OTHER" });
  assert.ok(restoreWorld(b, snap), "restoreWorld must accept the snapshot");
  assert.equal(stateFingerprint(b), stateFingerprint(a), "restored game must equal source at snapshot time");
  assert.equal(b.map, a.map, "restore must keep the static SHIP_MAP reference");

  // Both continue identically from the restored stream position
  drive(a, 180);
  drive(b, 180);
  assert.equal(stateFingerprint(b), stateFingerprint(a), "restored run must stay in lockstep");

  // Restore does not touch pause/speed (caller-controlled)
  const c = createGame({ ...BASE, seed: "SNAP-SEED" });
  restoreWorld(c, snap);
  assert.equal(c.paused, a.paused, "restore copies pause state from snapshot");
});

// ─── 5. snapshot is JSON-safe (no live refs, no cycles) ──────────────────────
check("SNAPSHOT IS JSON-SAFE", () => {
  const g = createGame({ ...BASE, seed: "JSON-SEED" });
  drive(g, 150);
  const snap = snapshotRun(g);
  const text = JSON.stringify(snap);
  const round = JSON.parse(text);
  assert.ok(validSnapshot(round), "JSON round-trip must still validate");
  // Restoring the JSON-parsed copy must equal restoring the original
  const a = createGame({ ...BASE, seed: "JSON-SEED" });
  const b = createGame({ ...BASE, seed: "JSON-SEED" });
  restoreWorld(a, snap);
  restoreWorld(b, round);
  assert.equal(stateFingerprint(a), stateFingerprint(b), "JSON round-trip must be lossless");
});

// ─── 6. validSnapshot rejects malformed input ────────────────────────────────
check("VALID SNAPSHOT REJECTS MALFORMED INPUT", () => {
  const good = snapshotRun(createGame({ ...BASE, seed: "GOOD" }));
  assert.equal(validSnapshot(good), true);
  assert.equal(validSnapshot(null), false);
  assert.equal(validSnapshot(undefined), false);
  assert.equal(validSnapshot({}), false);
  assert.equal(validSnapshot("string"), false);
  assert.equal(validSnapshot({ ...good, version: 99 }), false);
  assert.equal(validSnapshot({ ...good, seed: 5 }), false);
  assert.equal(validSnapshot({ ...good, rngState: null }), false);
  assert.equal(validSnapshot({ ...good, data: null }), false);
  assert.equal(validSnapshot({ ...good, data: { ...good.data, entities: [] } }), false);
  assert.equal(validSnapshot({ ...good, data: { ...good.data, playerId: "ghost" } }), false);
  assert.equal(validSnapshot({ ...good, data: { ...good.data, time: "NaN" } }), false);
  // restoreWorld refuses invalid snapshots and leaves the game untouched
  const g = createGame({ ...BASE, seed: "UNTOUCHED" });
  const before = stateFingerprint(g);
  assert.equal(restoreWorld(g, { ...good, version: 2 }), false);
  assert.equal(stateFingerprint(g), before, "invalid restore must leave the game untouched");
});

// ─── 7. localStorage round-trip under SAVE_KEY ───────────────────────────────
check("SAVE/LOAD ROUND-TRIP UNDER hollow_vessel_save_v1", () => {
  const store = new Map<string, string>();
  const fakeWindow = {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = fakeWindow;
  try {
    clearSavedRun();
    assert.equal(loadRunSnapshot(), null, "no snapshot before saving");
    const g = createGame({ ...BASE, seed: "STORE-SEED" });
    drive(g, 180);
    assert.equal(saveRun(g), true, "saveRun must report success");
    assert.ok(store.has(SAVE_KEY), `save must use key ${SAVE_KEY}`);
    assert.notEqual(SAVE_KEY, "hollow_vessel_archive_v1");
    assert.notEqual(SAVE_KEY, "hollow_vessel_relationships_v1");
    const loaded = loadRunSnapshot();
    assert.ok(loaded, "snapshot must load back");
    assert.equal(loaded!.seed, "STORE-SEED");
    assert.equal(loaded!.data.time, snapshotRun(g).data.time);
    // Restoring the stored snapshot reproduces the same state
    const fresh = createGame({ ...BASE, seed: "STORE-SEED" });
    assert.equal(restoreWorld(fresh, loaded!), true);
    assert.equal(stateFingerprint(fresh), stateFingerprint(g), "loaded snapshot must restore identically");
    // Corrupt payload → null (never throws)
    store.set(SAVE_KEY, "{not json");
    assert.equal(loadRunSnapshot(), null, "corrupt storage must return null");
    store.set(SAVE_KEY, JSON.stringify({ version: 1 }));
    assert.equal(loadRunSnapshot(), null, "structurally invalid storage must return null");
    clearSavedRun();
    assert.equal(loadRunSnapshot(), null, "clearSavedRun must remove the snapshot");
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

// ─── 8. long-run divergence guard (seed stability across a longer shift) ─────
check("LONG RUN (1500 TICKS) IS DETERMINISTIC", () => {
  const a = createGame({ ...BASE, seed: "LONG-SEED" });
  const b = createGame({ ...BASE, seed: "LONG-SEED" });
  drive(a, 1500);
  drive(b, 1500);
  assert.equal(stateFingerprint(a), stateFingerprint(b), "long runs must stay identical");
  console.log(`  [long] t=${a.time.toFixed(1)}s ending=${a.ending?.kind ?? "none"}`);
});

if (failures > 0) {
  console.log(`\nDETERMINISM & SNAPSHOT SUITES: ${failures} FAILED`);
  process.exit(1);
}
console.log("\nDETERMINISM & SNAPSHOT SUITES PASSED");
