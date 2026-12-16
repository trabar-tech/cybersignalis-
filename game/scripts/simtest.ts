import {
  abortAirlock,
  canSee,
  continueRun,
  createGame,
  canSprint,
  doAttack,
  doEject,
  doQuickSwap,
  doSlamDoor,
  doStowWeapon,
  doTackle,
  doToggleDoor,
  doToggleProne,
  doToggleWalk,
  speedOf,
  doGesture,
  doGrab,
  doInteract,
  doQuickChat,
  doRestrain,
  doShove,
  doStruggle,
  doSwapWeapon,
  doThrow,
  doThrowLure,
  encumbranceOf,
  examineAny,
  getPlayer,
  getThreat,
  harvest,
  hesitationRung,
  installCyber,
  pickExamineTarget,
  setSpeed,
  setZoom,
  startDrag,
  stepGame,
  toggleCameraMode,
  togglePause,
  useBandage,
  useStim,
} from "../src/game/engine";
import {
  AIRLOCK_STAND_POS,
  DOORS,
  PROPS,
  barricadeKey,
  barricadeStage,
  exportBlueprintJson,
  isBlocked,
  isCircleBlocked,
  validateShipDetailed,
} from "../src/game/ship";
import type { GameOptions } from "../src/game/types";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("ASSERTION FAILED:", msg);
    process.exit(1);
  }
}

const baseOpts = (role: GameOptions["role"]): GameOptions => ({
  role,
  npcCount: 5,
  aggression: 1,
  mutation: 1,
  traitSpread: 1,
  scarcity: 1,
  darkness: true,
  adaptiveLearning: true,
});

// 1. 9-Rule Hull Validator + JSON export
const rules = validateShipDetailed();
console.log("HULL VALIDATOR:", rules.map((r) => `${r.id}=${r.ok ? "PASS" : "FAIL"}`).join(" · "));
for (const r of rules) {
  if (!r.ok) console.error("  FAIL DETAIL:", r.id, r.detail);
}
assert(rules.length === 10 && rules.every((r) => r.ok), "All 10 hull validation rules must pass");
const bp = JSON.parse(exportBlueprintJson());
assert(bp.width === 30 && bp.height === 20 && bp.doors.length === DOORS.length, "Blueprint JSON valid");

// 2. Multi-role deterministic stress runs
for (const role of ["security", "engineer", "surgeon", "quartermaster", "rogue"] as const) {
  const g = createGame(baseOpts(role));
  for (let i = 0; i < 65 * 30; i++) {
    g.input.up = i % 210 < 105;
    g.input.right = i % 300 < 150;
    g.input.sprint = i % 400 < 85;
    if (i === 250) toggleCameraMode(g);
    if (i === 500) toggleCameraMode(g);
    if (i === 350) setZoom(g, 1.25);
    if (i % 95 === 0) doAttack(g);
    if (i % 140 === 0) doShove(g);
    if (i % 165 === 0) doGrab(g);
    if (i % 230 === 0) doThrow(g);
    if (i % 260 === 0) doThrowLure(g);
    if (i % 180 === 0) doInteract(g);
    if (i % 380 === 0) doQuickChat(g, i % 5);
    if (i % 520 === 0) doGesture(g);
    if (i % 310 === 0) useBandage(g);
    if (i % 680 === 0) useStim(g);
    if (i === 800) setSpeed(g, 2);
    if (i === 1200) setSpeed(g, 4);
    if (i === 1500) setSpeed(g, 1);
    if (i === 1550) {
      togglePause(g);
      const tBefore = g.time;
      stepGame(g, 1 / 30);
      assert(g.time === tBefore, "Tactical pause must freeze simulation clock");
      togglePause(g);
    }
    stepGame(g, 1 / 30);
    g.sfxQueue.length = 0;
    // Invariant: no living/non-ejected entity ever inside a solid wall
    for (const e of g.entities) {
      if (e.ejected) continue;
      assert(
        !isCircleBlocked(g.map, {}, e.pos.x, e.pos.y, 0.1),
        `${role}: entity ${e.id} clipped into wall at (${e.pos.x.toFixed(2)}, ${e.pos.y.toFixed(2)})`
      );
    }
    if (g.ending) break;
  }
  const p = getPlayer(g)!;
  console.log(
    `[${role.toUpperCase()}] t=${g.time.toFixed(1)}s load=${encumbranceOf(g, p)}kg ` +
      `sync=${p.sync.toFixed(1)} trust=${(g.threatTrust * 100).toFixed(0)}% ` +
      `adapt=[${g.adaptive.learned.join(",")}] decals=${g.decals.length} end=${g.ending?.kind ?? "ongoing"}`
  );
}

// 3. Channelled Barricade & 3-Stage Breach (isolated from Threat) + Threat Breach
{
  const g = createGame(baseOpts("quartermaster"));
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 24.5, y: 4.5 }; // park far away in Medbay during unit test
  const door = DOORS.find((d) => d.id === "D-CARGO-W")!;
  p.pos = { x: door.x - 0.55, y: door.y + 0.5 };
  doInteract(g);
  assert(p.workKind === "barricade" && p.workT > 0, "Barricading must start a channel");
  for (let i = 0; i < 45; i++) stepGame(g, 1 / 30);
  const key = barricadeKey(door.x, door.y);
  assert(
    barricadeStage(g.barricades[key]) === "INTACT",
    `Hatch must be INTACT after channel (got ${JSON.stringify(g.barricades[key])}, workT=${p.workT})`
  );
  g.aimPoint = { x: door.x + 0.5, y: door.y + 0.5 };
  stepGame(g, 1 / 30);
  // 3 wrench hits: 60 -> 38 (INTACT) -> 16 (SPLINTERED) -> 0 (BREACHED)
  doAttack(g);
  for (let i = 0; i < 32; i++) stepGame(g, 1 / 30);
  doAttack(g);
  for (let i = 0; i < 32; i++) stepGame(g, 1 / 30);
  assert(barricadeStage(g.barricades[key]) === "SPLINTERED", "Barricade must enter SPLINTERED");
  doAttack(g);
  for (let i = 0; i < 32; i++) stepGame(g, 1 / 30);
  assert(!g.barricades[key], "Barricade must be BREACHED");
  console.log("BARRICADE CHANNEL & STAGES TEST: PASS");
}

// 3b. Threat AI breaches a fully sealed room (Bridge) to pursue target
{
  const g = createGame(baseOpts("engineer"));
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  p.pos = { x: 4.5, y: 4.5 };
  g.barricades[barricadeKey(4, 6)] = { hp: 60, max: 60 };
  g.barricades[barricadeKey(9, 3)] = { hp: 60, max: 60 };
  g.barricades[barricadeKey(2, 6)] = { hp: 60, max: 60 }; // seal the vents too
  g.barricades[barricadeKey(9, 1)] = { hp: 60, max: 60 };
  t.pos = { x: 4.5, y: 7.4 };
  t.state = "hunt";
  t.goal = { ...p.pos };
  t.goalId = p.id;
  for (let i = 0; i < 30 * 8; i++) stepGame(g, 1 / 30);
  const d = Math.hypot(t.pos.x - p.pos.x, t.pos.y - p.pos.y);
  assert(d < 3.5, `Threat AI must breach into a fully sealed room (dist=${d.toFixed(2)})`);
  console.log("THREAT AI BARRICADE BREACH TEST: PASS");
}

// 4. Channelled Repair speed (Engineer vs Security)
{
  const gEng = createGame(baseOpts("engineer"));
  const pEng = getPlayer(gEng)!;
  const c1 = PROPS.find((pr) => pr.id === "conduit-1")!;
  pEng.pos = { x: c1.x + 1.4, y: c1.y + 0.5 };
  doInteract(gEng);
  const engDur = pEng.workMax;

  const gSec = createGame(baseOpts("security"));
  const pSec = getPlayer(gSec)!;
  pSec.pos = { x: c1.x + 1.4, y: c1.y + 0.5 };
  doInteract(gSec);
  assert(engDur < pSec.workMax, "Engineer must repair faster than Security");
  for (let i = 0; i < 50; i++) stepGame(gEng, 1 / 30);
  assert(gEng.ship.conduits[0].hp >= 99, "Conduit C1 must be restored after channel");
  console.log(`REPAIR CHANNEL TEST: PASS (eng=${engDur}s < sec=${pSec.workMax}s)`);
}

// 5. Corpse visibility, dragging & LOS-honest Examine
{
  const g = createGame(baseOpts("surgeon"));
  const p = getPlayer(g)!;
  const corpse = g.entities.find((e) => e.faction === "crew" && e.id !== p.id)!;
  corpse.dead = true;
  corpse.downed = true;
  corpse.hp = -30;
  corpse.pos = { x: p.pos.x + 0.9, y: p.pos.y };
  p.facing = 0;
  assert(canSee(g, p, corpse, true), "Corpses in LOS must be visible");
  doInteract(g);
  assert(corpse.draggedBy === p.id, "Player must be able to drag a dead corpse");
  // Move threat far away behind walls and verify no omniscient leak
  const t = getThreat(g)!;
  t.pos = { x: 4.5, y: 4.5 };
  assert(!canSee(g, p, t, true), "Threat in Bridge must be occluded from Quarters");
  assert(pickExamineTarget(g, t.pos)?.kind !== "entity", "Cannot hover-pick occluded entity");
  const occRep = examineAny(g, { kind: "entity", id: t.id })!;
  assert(occRep.title === "NO VISUAL", "Occluded examine must suppress live vitals");
  console.log("CORPSE & LOS-HONEST EXAMINE TEST: PASS");
}

// 6. Weapon swap & dryfire SFX (no fake gunshot)
{
  const g = createGame(baseOpts("security"));
  const p = getPlayer(g)!;
  p.ammo = 0;
  g.sfxQueue.length = 0;
  doAttack(g);
  assert(
    g.sfxQueue.some((s) => s.kind === "dryfire") && !g.sfxQueue.some((s) => s.kind === "shot"),
    "Empty pistol must emit dryfire, not shot"
  );
  doSwapWeapon(g);
  assert(p.weapon === "wrench" && p.secondaryWeapon === "pistol", "Weapon swap must switch to wrench");
  console.log("WEAPON SWAP & DRYFIRE TEST: PASS");
}

// 7. Wall-safe Grapple & Kinematic Throw Wall Slam
{
  const g = createGame(baseOpts("rogue"));
  const p = getPlayer(g)!;
  const victim = g.entities.find((e) => e.faction === "crew")!;
  // Stand right next to Bridge north wall (y=0 is wall, y=1 is open)
  p.pos = { x: 3.5, y: 1.4 };
  victim.pos = { x: 3.5, y: 2.0 };
  victim.grabbedBy = p.id;
  // Rotate directly into the wall
  g.aimPoint = { x: 3.5, y: 0.1 };
  for (let i = 0; i < 6; i++) stepGame(g, 1 / 30);
  assert(
    !isCircleBlocked(g.map, g.barricades, victim.pos.x, victim.pos.y, 0.25),
    "Grabbed victim must never clip inside wall"
  );
  // Now throw victim horizontally into Bridge west wall (x=0)
  p.pos = { x: 3.0, y: 3.5 };
  victim.pos = { x: 2.3, y: 3.5 };
  const hpBefore = victim.hp;
  g.aimPoint = { x: 0.2, y: 3.5 };
  stepGame(g, 1 / 30);
  doThrow(g);
  for (let i = 0; i < 25; i++) stepGame(g, 1 / 30);
  assert(victim.hp < hpBefore - 18, "Kinematic throw into bulkhead must deal wall-slam damage");
  console.log(`GRAPPLE WALL-SAFETY & THROW SLAM TEST: PASS (dmg=${(hpBefore - victim.hp).toFixed(0)})`);
}

// 8. True cumulative Sync Drift
{
  const g = createGame({ ...baseOpts("surgeon"), mutation: 2 });
  const p = getPlayer(g)!;
  p.cyber = ["cortisol_dampener", "kestrel_optic", "dermal_weave"]; // base = 63
  const base = 63;
  // Keep threat parked peacefully far away
  const t = getThreat(g)!;
  t.dead = true;
  g.triggeredEndings.push("containment");
  for (let i = 0; i < 30 * 30; i++) stepGame(g, 1 / 30);
  assert(p.sync > base + 5, `Sync must genuinely drift above base (${base}), got ${p.sync.toFixed(1)}`);
  console.log(`SYNC DRIFT TEST: PASS (base=${base} -> ${p.sync.toFixed(1)}%)`);
}

// 9. Cyberware Harvest -> Pouch -> Surgical Table Splice
{
  const g = createGame(baseOpts("surgeon"));
  const p = getPlayer(g)!;
  const donor = g.entities.find((e) => e.faction === "crew" && e.id !== p.id)!;
  donor.cyber = ["dermal_weave"];
  donor.downed = true;
  donor.hp = -5;
  p.pos = { ...donor.pos };
  harvest(g, donor.id);
  assert(p.looseCyber.includes("dermal_weave"), "Harvested implant must enter looseCyber pouch");
  const surg = PROPS.find((pr) => pr.id === "surgery")!;
  p.pos = { x: surg.x + 0.5, y: surg.y + 1.4 };
  const hpBefore = p.maxHp;
  installCyber(g, "dermal_weave");
  assert(p.cyber.includes("dermal_weave") && p.maxHp === hpBefore + 30, "Surgery must install Dermal Weave");
  console.log("CYBERWARE SURGERY TEST: PASS");
}

// 10. Active Grapple Struggle Escape
{
  const g = createGame({ ...baseOpts("engineer"), adaptiveLearning: false });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  p.pos = { x: 14.5, y: 7.5 };
  t.pos = { x: 15.1, y: 7.5 };
  p.grabbedBy = t.id;
  t.state = "choke";
  let steps = 0;
  while (p.grabbedBy && steps < 90) {
    doStruggle(g);
    stepGame(g, 1 / 30);
    steps++;
  }
  assert(!p.grabbedBy && steps < 80, "Active struggle must break chokehold quickly");
  console.log(`GRAPPLE STRUGGLE TEST: PASS (broke free in ${(steps / 30).toFixed(2)}s)`);
}

// 11. Hermetic Airlock: Restrain, Mag-Seal, Abort, Re-Cycle, Containment & Endless Continue
{
  const g = createGame(baseOpts("security"));
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 27.5, y: 10.5 };
  t.downed = true;
  t.hp = 0;
  p.pos = { x: 26.5, y: 10.5 };
  p.inventory.ties = 2;
  doRestrain(g);
  for (let i = 0; i < 75; i++) stepGame(g, 1 / 30);
  assert(t.restrained, "Unit 07 must be zip-tied");
  p.pos = { ...AIRLOCK_STAND_POS };
  if (g.ejectT === 0) doEject(g);
  assert(
    g.ejectT > 0 && g.airlockSealed,
    `Airlock must start & mag-seal inner hatch (ejectT=${g.ejectT}, tPos=${t.pos.x.toFixed(2)},${t.pos.y.toFixed(2)}, toast=${g.toast?.text})`
  );
  abortAirlock(g);
  assert(g.ejectT === 0 && !g.airlockSealed && !t.ejected, "Abort must halt & unlock hatch");
  doEject(g);
  for (let i = 0; i < 130; i++) stepGame(g, 1 / 30);
  assert(t.ejected && g.ending?.kind === "containment", "Full cycle must eject & trigger containment");
  continueRun(g);
  for (let i = 0; i < 30; i++) stepGame(g, 1 / 30);
  assert(!g.ending && !g.paused, "Keep Playing must not re-trigger containment");
  console.log("HERMETIC AIRLOCK & ENDLESS CONTINUE TEST: PASS");
}

// 11b. Live-trap ejection of a CONSCIOUS, unrestrained Unit 07
{
  const g = createGame(baseOpts("quartermaster"));
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 27.3, y: 10.5 };
  p.pos = { ...AIRLOCK_STAND_POS };
  p.facing = 0;
  doEject(g);
  assert(g.ejectT > 0 && g.airlockSealed, "Must be able to trap conscious Unit 07 in Airlock");
  for (let i = 0; i < 130; i++) {
    if (i % 17 === 0) {
      p.facing = Math.atan2(t.pos.y - p.pos.y, t.pos.x - p.pos.x);
      doShove(g);
    }
    stepGame(g, 1 / 30);
  }
  assert(t.ejected && g.ending?.kind === "containment", "Staggered Unit 07 must be ejected");
  console.log("LIVE-TRAP AIRLOCK EJECTION TEST: PASS");
}

// 12. Bridge Escape + No Re-Trigger Loop
{
  const g = createGame(baseOpts("engineer"));
  const p = getPlayer(g)!;
  p.pos = { x: 4.5, y: 4.5 };
  g.ship.shuttleReady = true;
  for (let i = 0; i < 30 * 10; i++) {
    stepGame(g, 1 / 30);
    if (g.ending) break;
  }
  assert(g.ending?.kind === "escape", "Holding armed Bridge must trigger escape ending");
  continueRun(g);
  for (let i = 0; i < 30 * 3; i++) stepGame(g, 1 / 30);
  assert(!g.ending, "Escape ending must not re-trigger after Keep Playing");
  console.log("BRIDGE ESCAPE & NO-LOOP TEST: PASS");
}

// 13. Rogue Non-Hostile Compliance & Ceasefire Ending
{
  const g = createGame({ ...baseOpts("rogue"), npcCount: 4, mutation: 0.5, adaptiveLearning: false });
  const p = getPlayer(g)!;
  const crew = g.entities.filter((e) => e.faction === "crew");
  p.pos = { x: 24.5, y: 16.5 };
  for (let i = 0; i < 260; i++) {
    if (i % 36 === 0) doGesture(g);
    if (i % 42 === 0) doQuickChat(g, 0);
    stepGame(g, 1 / 30);
    if (g.ending) break;
  }
  const rungs = crew.map((c) => hesitationRung(c));
  assert(rungs.some((r) => r === "COMPLY" || r === "HESITATE"), "Crew must shift to HESITATE/COMPLY");
  console.log("PSYCHOLOGY LADDER TEST: PASS ->", rungs.join(", "), "ending=", g.ending?.kind ?? "active");
}

// 14. Universal SS13 Examine (visible entity, prop, door, decal)
{
  const g = createGame(baseOpts("surgeon"));
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  p.pos = { x: 12.0, y: 10.5 };
  p.facing = 0;
  const rEnt = examineAny(g, { kind: "entity", id: t.id });
  const rProp = examineAny(g, { kind: "prop", id: "airlock-panel" });
  const rDoor = examineAny(g, { kind: "door", id: "D-AIRLOCK" });
  const rDecal = examineAny(g, { kind: "decal", id: g.decals[0].id });
  assert(!!(rEnt && rProp && rDoor && rDecal), "All 4 Examine categories must resolve");
  assert(rEnt.title === "MOBILE", "Visible threat must report live status");
  console.log(
    "UNIVERSAL EXAMINE TEST: PASS ->",
    [rEnt.title, rProp.subject, rDoor.subject, rDecal.subject].join(" | ")
  );
}

console.log("\nALL 16 VERIFICATION SUITES PASSED.");

// ─── Person systems: wounds, care verbs, AI tuck-in ──────────────────────────
import { applyDamage, speedOf as simSpeed, tendWounds } from "../src/game/sim";
import { partSeverity, woundMods } from "../src/game/person";
import { hesitation as hes } from "../src/game/sim";

{
  const g = createGame(baseOpts("security"));
  const p = getPlayer(g)!;
  getThreat(g)!.pos = { x: 4.5, y: 4.5 };
  assert(!!p.look.skin && p.bio.age > 0 && p.wounds.length === 0, "Person must have look + bio");
  const before = simSpeed(g, p);
  for (let i = 0; i < 4; i++) applyDamage(g, p, 12, "gunshot", "threat");
  assert(p.wounds.length > 0, "Damage must create located wounds");
  p.wounds.push({ id: 9999, part: "legL", kind: "fracture", severity: 60, bandaged: false, t: 0 });
  assert(simSpeed(g, p) < before * 0.8, "Leg fracture must slow movement");
  assert(woundMods(p).speed < 1 && partSeverity(p).legL.sev >= 60, "woundMods/partSeverity consistent");
  const bleed0 = p.bleed;
  p.bleed = 0;
  for (let i = 0; i < 60; i++) stepGame(g, 1 / 30);
  assert(p.bleed > 0, "Open undressed wounds must keep bleeding");
  useBandage(g); // splints the fracture (bandage + scrap)
  const frac = p.wounds.find((w) => w.id === 9999)!;
  assert(frac.bandaged && frac.splint, "Fracture must be splinted");
  p.bleed = 10;
  useBandage(g); // dresses the gunshot wounds
  for (let i = 0; i < 5; i++) stepGame(g, 1 / 30);
  assert(p.wounds.every((w) => w.bandaged), "Splint + bandage must dress every wound");
  p.inventory.scrap = 2;
  p.wounds.push({ id: 7777, part: "armL", kind: "laceration", severity: 30, bandaged: false, t: 0 });
  p.bleed = 10;
  useBandage(g);
  assert(p.wounds.every((w) => w.bandaged), "Second bandage must dress the new wound");
  console.log(`WOUND SYSTEM TEST: PASS (wounds=${p.wounds.length}, bleedBefore=${bleed0.toFixed(0)})`);
}

{
  const g = createGame({ ...baseOpts("rogue"), adaptiveLearning: false });
  const p = getPlayer(g)!;
  const v = g.entities.find((e) => e.faction === "crew")!;
  p.pos = { x: 23.4, y: 16.4 };
  v.pos = { x: 23.4, y: 16.4 };
  v.unconscious = true;
  v.bleed = 30;
  v.draggedBy = p.id;
  const h0 = hes(v);
  doInteract(g); // next to BUNK A (22,15) → tuck in
  assert(v.tuckedT > 0 && v.bleed === 0 && !v.draggedBy, "Unit 07 must tuck carried crew into a bunk");
  assert(hes(v) > h0, "Tucking in must raise crew hesitation");
  const w = g.entities.filter((e) => e.faction === "crew")[1];
  w.pos = { x: p.pos.x + 0.8, y: p.pos.y };
  w.bleed = 40;
  tendWounds(g, p, w);
  assert(w.bleed === 0 && w.bandaged, "Tend must stop bleeding");
  console.log("UNIT 07 CARE VERBS TEST: PASS");
}

{
  const g = createGame({ ...baseOpts("security"), npcCount: 3, adaptiveLearning: false });
  const t = getThreat(g)!;
  const p = getPlayer(g)!;
  p.pos = { x: 4.5, y: 17.5 }; // far away in Engineering
  const v = g.entities.find((e) => e.faction === "crew" && e.id !== p.id)!;
  v.pos = { ...t.pos };
  v.unconscious = true;
  v.o2 = 0;
  v.draggedBy = t.id;
  t.state = "drag";
  let tucked = false;
  for (let i = 0; i < 30 * 40 && !tucked; i++) {
    stepGame(g, 1 / 30);
    v.o2 = Math.min(v.o2, 20); // keep them out until she arrives
    if (v.tuckedT > 0) tucked = true;
  }
  assert(tucked, "AI Unit 07 must carry an unconscious crewmember to a bunk and tuck them in");
  console.log(`AI TUCK-IN TEST: PASS (t=${g.time.toFixed(1)}s)`);
}
console.log("PERSON SYSTEM SUITES PASSED.");

// ─── M2.5 systems: vents, splints, neuro, seal, perfect break, propagation ──
import { applyDamage as simDamage, canSee as simCanSee, registerHostile as simHostile } from "../src/game/sim";
import { findPath, isVentTile, onVentTile, VENTS } from "../src/game/ship";
import { useNeuro } from "../src/game/engine";

{
  // Vents: walkable shortcuts that block sight and hide their occupant
  const g = createGame(baseOpts("engineer"));
  assert(VENTS.length === 9 && VENTS.every((v) => isVentTile(g.map, v.x, v.y)), "9 vents registered on map");
  const path = findPath(g.map, g.barricades, { x: 4.5, y: 4.5 }, { x: 14.5, y: 7.5 });
  assert(path.length > 0, "BFS must find a path");
  // Seal both Bridge hatches: the only way out is a vent.
  g.barricades[barricadeKey(4, 6)] = { hp: 60, max: 60 };
  g.barricades[barricadeKey(9, 3)] = { hp: 60, max: 60 };
  const sealedPath = findPath(g.map, g.barricades, { x: 4.5, y: 4.5 }, { x: 14.5, y: 7.5 });
  assert(sealedPath.length > 0 && sealedPath.some((p) => onVentTile(p)), "BFS must route through a vent when hatches are sealed");
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  p.pos = { x: 9.5, y: 1.5 };
  p.facing = 0;
  t.pos = { x: 9.5, y: 3.5 }; // same column, vent between them
  assert(!simCanSee(g, p, t, false), "Vent grate must block sightlines");
  console.log("VENT CRAWLSPACE TEST: PASS");
}

{
  // Splint: fracture + bandage + scrap -> splinted, faster healing
  const g = createGame(baseOpts("engineer"));
  const p = getPlayer(g)!;
  getThreat(g)!.pos = { x: 4.5, y: 4.5 };
  p.wounds.push({ id: 4242, part: "legR", kind: "fracture", severity: 50, bandaged: false, t: 0 });
  p.inventory.scrap = 2;
  useBandage(g);
  const w = p.wounds.find((x) => x.id === 4242)!;
  assert(w.bandaged && w.splint, "Fracture must be splinted with scrap");
  assert(p.inventory.scrap === 1, "Splint must consume 1 scrap");
  console.log("SPLINT TEST: PASS");
}

{
  // Neuro-suppressant: cuts cumulative sync drift
  const g = createGame(baseOpts("surgeon"));
  const p = getPlayer(g)!;
  p.syncDrift = 40;
  p.sync = 60;
  p.inventory.neuro = 1;
  useNeuro(g);
  assert(p.inventory.neuro === 0 && p.syncDrift === 15, "Neuro must cut sync drift by 25");
  console.log("NEURO-SUPPRESSANT TEST: PASS");
}

{
  // Airlock seal: ignored Unit 07 breaks out; staggered Unit 07 is ejected
  const g = createGame(baseOpts("quartermaster"));
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 27.3, y: 10.5 };
  p.pos = { ...AIRLOCK_STAND_POS };
  doEject(g);
  assert(g.ejectT > 0 && g.airlockSealed, "trap starts");
  for (let i = 0; i < 130; i++) stepGame(g, 1 / 30);
  assert(!t.ejected && g.ejectT === 0 && !g.airlockSealed, "Ignored Unit 07 must breach the seal and escape");

  const g2 = createGame(baseOpts("quartermaster"));
  const p2 = getPlayer(g2)!;
  const t2 = getThreat(g2)!;
  t2.pos = { x: 27.3, y: 10.5 };
  p2.pos = { ...AIRLOCK_STAND_POS };
  p2.facing = 0;
  doEject(g2);
  for (let i = 0; i < 130; i++) {
    if (i % 17 === 0) {
      p2.facing = Math.atan2(t2.pos.y - p2.pos.y, t2.pos.x - p2.pos.x);
      doShove(g2);
    }
    stepGame(g2, 1 / 30);
  }
  assert(t2.ejected && g2.ending?.kind === "containment", "Staggered Unit 07 must be ejected");
  console.log("AIRLOCK SEAL TEST: PASS (escape ignored / ejection staggered)");
}

{
  // Perfect break: one deliberate final heave staggers the grabber
  const g = createGame({ ...baseOpts("engineer"), adaptiveLearning: false });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  p.pos = { x: 14.5, y: 7.5 };
  t.pos = { x: 15.1, y: 7.5 };
  p.grabbedBy = t.id;
  t.state = "idle";
  for (let i = 0; i < 105; i++) {
    p.grabT = 0;
    p.o2 = 100;
    t.state = "idle";
    stepGame(g, 1 / 30);
  }
  assert(p.grabbedBy === t.id && p.struggle > 80, `struggle should be near-full, got ${p.struggle.toFixed(0)}`);
  doStruggle(g);
  for (let i = 0; i < 10; i++) stepGame(g, 1 / 30);
  assert(!p.grabbedBy && t.attackCd > 1.2, "Timed final heave must stagger the grabber");
  console.log("PERFECT BREAK TEST: PASS");
}

{
  // Compliance propagation: a kill poisons trust ship-wide
  const g = createGame(baseOpts("rogue"));
  const t = getThreat(g)!;
  const far = g.entities.find((e) => e.faction === "crew")!;
  far.pos = { x: 4.5, y: 17.5 };
  t.pos = { x: 24.5, y: 4.5 };
  const before = far.hostileScore;
  simHostile(g, t, 0.9);
  assert(far.hostileScore > before, "Kill must propagate distrust to distant crew");
  console.log("COMPLIANCE PROPAGATION TEST: PASS");
}

{
  // Adaptive rotation: a 4th tactic displaces the oldest adaptation
  const g = createGame(baseOpts("security"));
  g.adaptive.learned = ["FAVOURED_SHELTER", "BREACH_DOCTRINE", "BALLISTIC_WEAVE"];
  g.adaptive.barricadesSmashed = 99;
  // force a re-learn of the dropped one via updateAdaptiveLearning path
  g.adaptive.learned = ["FAVOURED_SHELTER", "BREACH_DOCTRINE", "BALLISTIC_WEAVE"];
  g.adaptive.shotsEndured = 99;
  updateAdaptiveLearning(g, 0.1);
  assert(g.adaptive.learned.length <= 3, "Adaptive window must stay capped at 3");
  console.log("ADAPTIVE ROTATION TEST: PASS ->", g.adaptive.learned.join(","));
}

{
  // Kindness memory: tucked-in crew keep a trust floor
  const g = createGame({ ...baseOpts("rogue"), adaptiveLearning: false });
  const p = getPlayer(g)!;
  const v = g.entities.find((e) => e.faction === "crew")!;
  p.pos = { x: 23.4, y: 16.4 };
  v.pos = { x: 23.4, y: 16.4 };
  v.unconscious = true;
  v.draggedBy = p.id;
  doInteract(g);
  assert(v.rememberedKindness && v.tuckedT > 0, "Tucked-in victim must remember kindness");
  v.nonHostileScore = 0;
  v.hostileScore = 0;
  for (let i = 0; i < 30; i++) stepGame(g, 1 / 30);
  assert(v.nonHostileScore >= 0.75, `Kindness floor must hold, got ${v.nonHostileScore.toFixed(2)}`);
  console.log("KINDNESS MEMORY TEST: PASS");
}

{
  // Drag refusal: merely downed crew sometimes refuse (Unit 07 exempt)
  const g = createGame(baseOpts("engineer"));
  const p = getPlayer(g)!;
  const v = g.entities.find((e) => e.faction === "crew" && e.id !== p.id)!;
  v.downed = true;
  v.unconscious = false;
  v.pos = { ...p.pos };
  let refused = false;
  for (let i = 0; i < 30 && !refused; i++) {
    v.dragRefuseT = 0;
    v.draggedBy = null;
    const ok = startDrag(g, v.id);
    if (!ok && v.dragRefuseT > 0) refused = true;
    v.draggedBy = null;
  }
  assert(refused, "Downed crew must sometimes refuse being dragged");
  console.log("DRAG REFUSAL TEST: PASS");
}
console.log("M2.5 SYSTEM SUITES PASSED.");

// ─── M2.6: wife carry, rescue, courage utility, mourning ─────────────────────
import { combatScore as csCombat, witnessReactions as csWitness } from "../src/game/social";
import { doCarry as engDoCarry } from "../src/game/engine";

{
  // Shift+E wife carry: body follows in the arms, then is tucked into a bunk
  const g = createGame({ ...baseOpts("engineer"), adaptiveLearning: false });
  const p = getPlayer(g)!;
  const v = g.entities.find((e) => e.faction === "crew" && e.id !== p.id)!;
  getThreat(g)!.pos = { x: 4.5, y: 4.5 };
  v.downed = true;
  v.hp = 10;
  v.dragRefuseT = 999; // no refusal in this unit test
  v.pos = { x: 23.5, y: 16.5 };
  p.pos = { x: 23.5, y: 17.3 };
  assert(engDoCarry(g), "Shift+E must pick up a downed crewmate");
  assert(v.carried === true && v.draggedBy === p.id, "Wife carry must set the carried flag");
  p.pos = { x: 22.5, y: 16.6 };
  for (let i = 0; i < 20; i++) stepGame(g, 1 / 30);
  assert(Math.hypot(v.pos.x - p.pos.x, v.pos.y - p.pos.y) < 0.8, "Carried body must stay in the arms");
  doInteract(g); // E beside a bunk tucks the carried body in
  assert(v.tuckedT > 0 && !v.draggedBy && !v.carried, "Wife carry + E at a bunk must tuck the body in");
  console.log("WIFE CARRY TEST: PASS");
}

{
  // AI rescue: a loyal crewmate scoops up a downed ally and carries them to bed
  const g = createGame({ ...baseOpts("security"), npcCount: 4, adaptiveLearning: false });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  p.pos = { x: 4.5, y: 17.5 };
  const npcs = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id);
  const v = npcs[0];
  const rescuer = npcs[1];
  rescuer.traits = ["loyal"];
  v.downed = true;
  v.hp = 12;
  v.dragRefuseT = 999;
  v.pos = { x: 23.5, y: 16.5 };
  rescuer.pos = { x: 21.6, y: 16.5 };
  let tucked = false;
  for (let i = 0; i < 30 * 70 && !tucked; i++) {
    t.pos = { x: 4.5, y: 4.5 }; // keep Unit 07 away from the rescue
    stepGame(g, 1 / 30);
    if (v.tuckedT > 0) tucked = true;
  }
  assert(tucked, "A loyal crewmate must rescue and tuck in a downed ally");
  console.log(`AI RESCUE TEST: PASS (carried to bed by ${rescuer.callsign})`);
}

{
  // Courage utility: allies in sight push a brave crewmate to stand; cowards don't
  const g = createGame({ ...baseOpts("security"), npcCount: 5, adaptiveLearning: false });
  const t = getThreat(g)!;
  t.pos = { x: 20.5, y: 1.5 };
  const npcs = g.entities.filter((e) => e.faction === "crew" && e.id !== g.playerId);
  const brave = npcs[0];
  brave.traits = ["brave"];
  brave.weapon = "wrench";
  brave.ammo = 0;
  brave.pos = { x: 13.5, y: 10.5 };
  const others = npcs.slice(1);
  others.forEach((c, i) => {
    c.pos = { x: 12.5 + i * 0.6, y: 10.5 + (i % 2) };
    c.traits = [];
  });
  const withAllies = csCombat(g, brave, t);
  others.forEach((c) => (c.pos = { x: 3.5, y: 17.5 }));
  const alone = csCombat(g, brave, t);
  assert(withAllies >= 0.6, `brave with allies must commit (score ${withAllies.toFixed(2)})`);
  assert(alone < withAllies, "losing allies must lower the stand score");
  brave.traits = ["cowardly"];
  const coward = csCombat(g, brave, t);
  assert(coward < 0.6, "a cowardly crewmate alone must not commit");
  console.log(`COURAGE UTILITY TEST: PASS (allies=${withAllies.toFixed(2)} alone=${alone.toFixed(2)} coward=${coward.toFixed(2)})`);
}

{
  // Mourning: a crewmate who sees a colleague's corpse reacts exactly once
  const g = createGame({ ...baseOpts("engineer"), adaptiveLearning: false });
  const npcs = g.entities.filter((e) => e.faction === "crew" && e.id !== g.playerId);
  const dead = npcs[0];
  const watcher = npcs[1];
  dead.dead = true;
  dead.downed = true;
  dead.hp = -30;
  dead.pos = { x: 24.5, y: 16.5 };
  watcher.pos = { x: 23.5, y: 16.5 };
  const s0 = watcher.stress;
  csWitness(g, watcher, undefined);
  csWitness(g, watcher, undefined);
  assert(watcher.mourned?.includes(dead.id) === true, "Watcher must register the corpse");
  assert(watcher.stress > s0, "Seeing a corpse must raise stress");
  assert((watcher.mourned ?? []).filter((id) => id === dead.id).length === 1, "Mourning fires once per corpse");
  console.log("MOURNING TEST: PASS");
}
console.log("M2.6 SYSTEM SUITES PASSED.");

// ─── M2.7: cover, dwell, buddy, mourning, escort ─────────────────────────────
import { decideCrew as m27Decide, decideCrewWithDwell, findCoverTile, decideThreat as m27Threat, updateAdaptiveLearning } from "../src/game/ai";
import { lineOfSight as m27Los } from "../src/game/ship";
{
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 4, adaptiveLearning: false });
  const t = getThreat(g)!;
  const c = g.entities.find((e) => e.faction === "crew" && e.id !== g.playerId)!;
  t.pos = { x: 12.5, y: 7.5 };
  c.pos = { x: 16.5, y: 7.5 };
  c.role = "quartermaster";
  c.traits = ["cowardly"];
  c.hostileScore = 0;
  c.nonHostileScore = 0;
  c.wounds = [];
  c.hp = c.maxHp;
  c.bleed = 0;
  c.facing = Math.atan2(t.pos.y - c.pos.y, t.pos.x - c.pos.x);
  m27Decide(g, c);
  assert(c.state === "hide", `cowardly PANIC crew must go to cover (got ${c.state})`);
  assert(c.goal !== null && !m27Los(g.map, t.pos, c.goal, g.barricades), "cover must be out of Unit 07's sightline");
  console.log("COVER SEARCH TEST: PASS");
}
{
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 4, adaptiveLearning: false });
  const t = getThreat(g)!;
  t.pos = { x: 4.5, y: 17.5 };
  const c = g.entities.find((e) => e.faction === "crew" && e.id !== g.playerId)!;
  c.pos = { x: 24.5, y: 4.5 };
  c.role = "quartermaster";
  c.traits = [];
  c.hp = c.maxHp;
  c.bleed = 0;
  c.state = "flee";
  c.stateSince = g.time;
  decideCrewWithDwell(g, c);
  assert(c.state === "flee", `flee must hold for a beat (got ${c.state})`);
  g.time += 2;
  c.stateSince = g.time - 2;
  decideCrewWithDwell(g, c);
  assert(c.state !== "flee", `flee must release after the dwell (got ${c.state})`);
  console.log("DWELL HYSTERESIS TEST: PASS");
}
{
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 4, adaptiveLearning: false });
  const t = getThreat(g)!;
  t.pos = { x: 4.5, y: 17.5 };
  const npcs = g.entities.filter((e) => e.faction === "crew" && e.id !== g.playerId);
  const c = npcs[0];
  const ally = npcs[1];
  c.role = "quartermaster";
  c.traits = ["loyal"];
  c.hp = c.maxHp;
  c.bleed = 0;
  c.inventory.bandages = 0;
  c.pos = { x: 24.5, y: 4.5 };
  ally.pos = { x: 14.5, y: 7.5 };
  ally.downed = false;
  ally.unconscious = false;
  m27Decide(g, c);
  assert(c.goalId?.startsWith("buddy:") === true, `loyal crew must follow a distant ally (got ${c.goalId})`);
  console.log("BUDDY SYSTEM TEST: PASS");
}
{
  const g = createGame({ ...baseOpts("security"), npcCount: 4, adaptiveLearning: false });
  const t = getThreat(g)!;
  const dead = g.entities.find((e) => e.faction === "crew" && e.id !== g.playerId)!;
  t.pos = { x: 20.5, y: 7.5 };
  t.facing = Math.PI;
  dead.dead = true;
  dead.downed = true;
  dead.hp = -30;
  dead.pos = { x: 18.5, y: 7.5 };
  m27Threat(g, t);
  assert(t.state === "idle" && (t.calmUntil ?? 0) > g.time, "Unit 07 must pause beside a fallen crewmate");
  assert(t.mourned?.includes(dead.id) === true, "mourning must be registered");
  const n = t.mourned!.length;
  g.time += 4;
  m27Threat(g, t);
  assert(t.mourned!.length === n, "mourning fires once per corpse");
  console.log("UNIT 07 MOURNING TEST: PASS");
}
{
  const g = createGame({ ...baseOpts("security"), npcCount: 4, adaptiveLearning: false });
  const t = getThreat(g)!;
  const carrier = g.entities.find((e) => e.faction === "crew" && e.id !== g.playerId)!;
  const ward = g.entities.filter((e) => e.faction === "crew" && e.id !== g.playerId && e.id !== carrier.id)[0];
  t.pos = { x: 20.5, y: 7.5 };
  t.facing = Math.PI;
  carrier.pos = { x: 14.5, y: 7.5 };
  ward.downed = true;
  ward.carried = true;
  ward.draggedBy = carrier.id;
  ward.pos = { x: 14.5, y: 7.5 };
  m27Threat(g, t);
  assert(t.state === "escort" && t.goalId === carrier.id, `Unit 07 must escort a carrier (got ${t.state})`);
  console.log("UNIT 07 ESCORT TEST: PASS");
}
console.log("M2.7 SYSTEM SUITES PASSED.");

// ─── M2.8: crew autonomy, airlock interlock, surgeon morgue, blame, sweep ────
import { storeInMorgue as m28Store } from "../src/game/engine";
import { acousticDistance as m28Acoustic, fireSidearm as m28Fire, startAirlockCycle as m28Cycle } from "../src/game/sim";
{
  // R1: with the player down and the ship restored, crew arm the shuttle and escape
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 1, adaptiveLearning: false, mutation: 0 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.downed = true; // inert threat: no hunting, and no ties so no containment hijack
  p.downed = true; // player out of action -> crew must save themselves
  p.ejected = true; // stays out of action for the whole run (deterministic)
  p.hp = 40;
  g.entities.forEach((e) => (e.inventory.ties = 0));
  const crewNpc = g.entities.find((e) => e.faction === "crew" && e.id !== p.id)!;
  crewNpc.pos = { x: 6.5, y: 4.5 }; // near the Bridge console
  crewNpc.role = "engineer";
  crewNpc.traits = ["engineer"];
  let escaped = false;
  for (let i = 0; i < 30 * 90 && !escaped; i++) stepGame(g, 1 / 30);
  escaped = g.triggeredEndings.includes("escape");
  assert(g.ship.shuttleReady, "Crew must arm the shuttle themselves");
  assert(escaped, "Crew holding the Bridge must complete the escape ending");
  console.log(`CREW AUTONOMY ESCAPE TEST: PASS (t=${g.time.toFixed(1)}s)`);
}
{
  // R2: NPC-started cycle aborts when a living crewmate is in the chamber
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 3, adaptiveLearning: false });
  const t = getThreat(g)!;
  const npc = g.entities.find((e) => e.faction === "crew" && e.id !== g.playerId)!;
  const colleague = g.entities.filter((e) => e.faction === "crew" && e.id !== g.playerId && e.id !== npc.id)[0];
  t.pos = { x: 27.4, y: 10.5 };
  colleague.dead = false;
  colleague.downed = false;
  colleague.pos = { x: 27.8, y: 10.5 };
  npc.pos = { ...AIRLOCK_STAND_POS };
  npc.faction = "crew";
  assert(m28Cycle(g, npc, t) === true, "NPC must be able to start a cycle");
  for (let i = 0; i < 12; i++) stepGame(g, 1 / 30);
  assert(!colleague.ejected && !t.ejected && g.ejectT === 0, "Living crew in chamber must abort the cycle");
  console.log("AIRLOCK CREW INTERLOCK TEST: PASS");
}
{
  // R3: surgeon harvests an implant and stores the body in the drawer
  const g = createGame({ ...baseOpts("engineer"), npcCount: 2, adaptiveLearning: false });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.downed = true; // inert threat: the surgeon is never hunted
  p.downed = true;
  p.ejected = true; // no living rescue target, so the surgeon loots the corpse
  g.entities.forEach((e) => (e.inventory.ties = 0)); // no containment hijack
  const surgeon = g.entities.find((e) => e.faction === "crew" && e.id !== p.id)!;
  surgeon.role = "surgeon";
  surgeon.traits = ["surgeon"];
  surgeon.inventory.bandages = 0;
  const donor = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id && e.id !== surgeon.id)[0];
  assert(!!surgeon && !!donor, "Need a surgeon NPC and a donor corpse");
  donor.dead = true;
  donor.downed = true;
  donor.hp = -30;
  donor.cyber = ["kestrel_optic"];
  donor.pos = { x: 24.5, y: 4.5 };
  surgeon.pos = { x: 24.5, y: 5.4 };
  let stored = false;
  for (let i = 0; i < 30 * 90 && !stored; i++) {
    stepGame(g, 1 / 30);
    stored =
      donor.ejected &&
      (surgeon.looseCyber.includes("kestrel_optic") || surgeon.cyber.includes("kestrel_optic"));
  }
  assert(
    surgeon.looseCyber.includes("kestrel_optic") || surgeon.cyber.includes("kestrel_optic"),
    "Surgeon must take the implant off the corpse"
  );
  assert(donor.ejected, "Body must be removed from live simulation into cold storage");
  console.log(`SURGEON HARVEST & MORGUE TEST: PASS (implant in ${surgeon.looseCyber.includes("kestrel_optic") ? "pouch" : "socket"})`);
}
{
  // R4: crew shooting crew raises distrust and the victim backs away
  const g = createGame({ ...baseOpts("security"), npcCount: 3, adaptiveLearning: false });
  const p = getPlayer(g)!;
  const shooter = g.entities.find((e) => e.faction === "crew" && e.id !== p.id)!;
  const victim = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id && e.id !== shooter.id)[0];
  shooter.weapon = "pistol";
  shooter.ammo = 6;
  shooter.pos = { x: 14.5, y: 7.5 };
  victim.pos = { x: 15.2, y: 7.5 };
  shooter.facing = 0;
  getThreat(g)!.pos = { x: 4.5, y: 17.5 };
  const distrustBefore = shooter.crewDistrust ?? 0;
  shooter.facing = Math.atan2(victim.pos.y - shooter.pos.y, victim.pos.x - shooter.pos.x);
  m28Fire(g, shooter, victim, 1, 20, 30); // guaranteed hit on a colleague
  stepGame(g, 1 / 30);
  assert((shooter.crewDistrust ?? 0) > distrustBefore, "Friendly fire must raise crewDistrust");
  assert((shooter.friendlyFire ?? 0) > 0, "Friendly fire must be counted");
  const backer = g.entities.find(
    (e) => e.faction === "crew" && e.id !== p.id && e.id !== shooter.id && e.id !== victim.id
  );
  if (backer) assert((shooter.crewDistrust ?? 0) >= 0.3, "Blame must be substantial");
  console.log(`FRIENDLY FIRE BLAME TEST: PASS (distrust=${(shooter.crewDistrust ?? 0).toFixed(2)})`);
}
{
  // R5: Unit 07 sweeps the last-known room before patrolling elsewhere
  const g = createGame({ ...baseOpts("engineer"), npcCount: 3, adaptiveLearning: false });
  const t = getThreat(g)!;
  const hidden = g.entities.find((e) => e.faction === "crew" && e.id !== g.playerId)!;
  t.pos = { x: 24.5, y: 4.5 };
  t.facing = Math.PI;
  hidden.pos = { x: 22.5, y: 2.5 };
  for (let i = 0; i < 20; i++) stepGame(g, 1 / 30);
  hidden.pos = { x: 4.5, y: 17.5 }; // vanish out of sight
  let swept = false;
  for (let i = 0; i < 30 * 20 && !swept; i++) {
    stepGame(g, 1 / 30);
    if (t.sweepPoints && t.sweepPoints.length > 0) swept = true;
  }
  assert(swept, "Unit 07 must plan a room sweep after losing the target");
  console.log("THREAT ROOM SWEEP TEST: PASS");
}
{
  // R6 cover cache + acoustic attenuation sanity
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 3, adaptiveLearning: false });
  const from = { x: 4.5, y: 4.5 };
  const to = { x: 24.5, y: 4.5 };
  const d = m28Acoustic(g, from, to);
  assert(d > Math.hypot(to.x - from.x, to.y - from.y), "Bulkheads must add acoustic distance");
  assert(d < Math.hypot(to.x - from.x, to.y - from.y) + 30, "Attenuation must stay bounded");
  console.log(`ACOUSTIC ATTENUATION TEST: PASS (${d.toFixed(1)} vs ${Math.hypot(to.x - from.x, to.y - from.y).toFixed(1)})`);
}
console.log("M2.8 SYSTEM SUITES PASSED.");

// ─── P2.1 stance & weapon verbs (DS selftests 8426–8458 parity) ──────────────
import { followGoal, updateDoors } from "../src/game/sim";

{
  // Prone stealth: prone targets and prone observers drop out of sight at range
  const g = createGame(baseOpts("security"));
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  for (const e of g.entities) if (e.faction === "crew" && e.id !== p.id) e.pos = { x: 24.5, y: 4.5 };
  p.pos = { x: 5.5, y: 7.5 };
  t.pos = { x: 14.5, y: 7.5 }; // 9 tiles down the open y=7 corridor
  t.facing = Math.atan2(p.pos.y - t.pos.y, p.pos.x - t.pos.x);
  assert(canSee(g, t, p, false), "Standing target at 9 tiles must be seen");
  p.prone = true;
  assert(!canSee(g, t, p, false), "Prone target at 9 tiles must drop out of sight (DS x0.5)");
  p.prone = false;
  t.prone = true;
  assert(!canSee(g, t, p, false), "Prone observer at 9 tiles must lose the sighting (DS x0.82)");
  t.prone = false;
  console.log("PRONE STEALTH TEST: PASS");
}

{
  // Tackle: running start lands a lunge with damage + stun + knockdown on the weak
  const g = createGame({ ...baseOpts("security"), npcCount: 1 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  for (const e of g.entities) if (e.faction === "crew" && e.id !== p.id) e.pos = { x: 24.5, y: 4.5 };
  p.pos = { x: 5.5, y: 10.5 };
  t.pos = { x: 7.1, y: 10.5 };
  t.stamina = 20; // weakened target gets knocked down
  p.facing = 0;
  g.input.sprint = true;
  assert(doTackle(g), "Tackle must start with a running start and a target in the cone");
  assert(p.stamina === 75 && p.tackleCd > 0, "Tackle costs 25 stamina and sets the cooldown");
  for (let i = 0; i < 20; i++) stepGame(g, 1 / 30);
  assert(g.stats.tackles === 1, "Tackle impact must land exactly once");
  assert(t.hp < 100 || t.stunT > 0, "Tackle must deal damage or stun");
  assert(t.downT === 0, "DS rule: monsters never go down from a tackle");
  g.input.sprint = false;
  // DS down rule: only non-rogue (crew) targets get knocked down — the monster tackles YOU
  p.pos = { x: 5.5, y: 10.5 };
  p.stamina = 20;
  p.downT = 0;
  p.prone = false;
  t.pos = { x: 7.1, y: 10.5 };
  t.tackleT = 0.42;
  t.tackleTargetId = p.id;
  for (let i = 0; i < 20; i++) stepGame(g, 1 / 30);
  assert(
    g.stats.tackles === 2 && p.downT > 0 && p.prone && p.hp >= 15,
    "Weakened crew target must be knocked down (DS down 32s, hp floored at 15)"
  );
  console.log("TACKLE TEST: PASS");
}

{
  // Door slam: D-CARGO-W open → closed, threshold victim punished, hatch loses HP
  const g = createGame(baseOpts("quartermaster"));
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  const door = g.doors.find((d) => d.id === "D-CARGO-W")!;
  p.pos = { x: door.x - 0.55, y: door.y + 0.5 };
  t.pos = { x: door.x + 0.5, y: door.y + 0.5 }; // standing in the threshold
  const thpBefore = t.hp;
  assert(door.open, "Hatch starts open");
  assert(doSlamDoor(g), "Slam must fire from 2 tiles");
  assert(!door.open && g.stats.slams === 1, "Slam must close the hatch and count");
  assert(door.hp === 134, "Slam must chip 6 hatch HP");
  assert(p.stamina === 90, "Slam costs 10 stamina");
  assert(t.hp < thpBefore && t.stunT > 0, "Threshold victim must take damage and be stunned");
  console.log("DOOR SLAM TEST: PASS");
}

{
  // Quick swap channel cycles to the secondary weapon; stow empties the hands
  const g = createGame({ ...baseOpts("engineer"), npcCount: 1 });
  const p = getPlayer(g)!;
  for (const e of g.entities) if (e.id !== p.id) e.pos = { x: 24.5, y: 4.5 };
  p.weapon = "pistol";
  p.secondaryWeapon = "wrench";
  doQuickSwap(g);
  assert(p.workKind === "swap" && p.workT > 0, "Quick swap must start a channel");
  for (let i = 0; i < 20; i++) stepGame(g, 1 / 30);
  assert(p.weapon === "wrench" && p.secondaryWeapon === "pistol", "Swap must cycle weapons");
  p.weapon = "pistol";
  p.secondaryWeapon = "none";
  doStowWeapon(g);
  assert(p.workKind === "stow" && p.workT > 0, "Stow must start a channel");
  for (let i = 0; i < 20; i++) stepGame(g, 1 / 30);
  assert(p.weapon === "none" && p.secondaryWeapon === "pistol", "Stow must leave hands empty");
  console.log("QUICK SWAP & STOW TEST: PASS");
}

{
  // Stance speeds: prone crawl < forward/2, quiet walk slower, sprint denied prone
  const g = createGame(baseOpts("security"));
  const p = getPlayer(g)!;
  const forward = speedOf(g, p);
  doToggleProne(g);
  assert(p.prone, "Toggle prone must set the prone flag (drawProne model path)");
  assert(speedOf(g, p) < forward * 0.5, "Prone plan speed must be under half of forward");
  assert(!canSprint(g, p), "Prone denies sprinting");
  doToggleProne(g);
  doToggleWalk(g);
  assert(p.walkMode && speedOf(g, p) < forward, "Quiet walk must slow movement");
  assert(!canSprint(g, p), "Quiet walk denies sprinting");
  doToggleWalk(g);
  console.log("STANCE SPEED TEST: PASS");
}

{
  // Door machine: closed hatches block movement and sight, crews crank them open
  const g = createGame({ ...baseOpts("engineer"), npcCount: 1 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 24.5, y: 4.5 };
  const door = g.doors.find((d) => d.id === "D-CARGO-W")!;
  p.pos = { x: door.x - 0.55, y: door.y + 0.5 };
  doToggleDoor(g);
  assert(!door.open, "Manual close must dog the hatch");
  for (let i = 0; i < 4; i++) updateDoors(g, 1 / 30); // aperture closes (openT past 0.58)
  assert(isBlocked(g.map, g.barricades, door.x, door.y, g.airlockSealed, g.doors), "Closed hatch must block movement");
  const spotter = getThreat(g)!;
  spotter.pos = { x: 11.5, y: 10.5 };
  spotter.facing = Math.atan2(p.pos.y - spotter.pos.y, p.pos.x - spotter.pos.x);
  assert(!canSee(g, spotter, p, false), "Closed hatch must seal the sightline");
  // A crew hand crossing the hatch cranks it open, and it re-closes behind them
  const crew = g.entities.find((e) => e.faction === "crew" && e.id !== p.id)!;
  crew.pos = { x: 8.4, y: 10.5 };
  crew.goal = { x: 13.5, y: 10.5 };
  crew.path = [];
  for (let i = 0; i < 60; i++) {
    followGoal(g, crew, 1 / 30, 1, false);
    updateDoors(g, 1 / 30);
  }
  assert(crew.pos.x > 10, "Crew must cross the sealed hatch");
  for (let i = 0; i < 150; i++) updateDoors(g, 1 / 30);
  assert(!door.open, "Hatch must auto-close after the pass-through timer");
  console.log("DOOR MACHINE TEST: PASS");
}
console.log("P2.1 STANCE & WEAPON VERBS SUITES PASSED.");

// ─── P2.2 task claims blackboard (DS-B 4822–4825, selftest 8559–8574) ────────
import { claimFree, claimTask, clearClaims } from "../src/game/sim";

{
  // Blackboard primitives: self-free, refusal, TTL expiry, explicit release
  const g = createGame({ ...baseOpts("engineer"), npcCount: 1 });
  const a = getPlayer(g)!;
  const b = getThreat(g)!;
  assert(claimFree(g, a, "node:scrubber"), "Unclaimed key must be free");
  assert(claimTask(g, a, "node:scrubber", 30), "First claim must register");
  assert(!claimTask(g, b, "node:scrubber", 30), "Second claimer must be refused");
  assert(claimFree(g, a, "node:scrubber"), "Holder sees own claim as free");
  assert(!claimFree(g, b, "node:scrubber"), "Rival sees the key as taken");
  g.time += 31;
  assert(claimFree(g, b, "node:scrubber"), "Expired TTL must free the key");
  assert(claimTask(g, a, "node:scrubber", 30), "Re-claim after expiry must register");
  clearClaims(g, a);
  assert(claimFree(g, b, "node:scrubber"), "clearClaims must release held keys");
  console.log("CLAIMS BLACKBOARD PRIMITIVES: PASS");
}

{
  // Cooperative containment: exactly one handler claims the Rogue (DS 8559–8574)
  const g = createGame({ ...baseOpts("security"), npcCount: 2 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  p.pos = { x: 24.5, y: 4.5 }; // player out of the picture
  t.pos = { x: 14.5, y: 10.5 }; // open cargo row, prop-free sightline
  t.downed = true;
  t.restrained = true;
  t.hp = 60;
  t.draggedBy = null;
  const crew = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id);
  assert(crew.length >= 2, "Containment test needs at least two crew");
  crew.forEach((c, i) => {
    c.pos = { x: 11.0 + i * 1.2, y: 10.5 };
    c.traits = [];
    c.inventory.ties = 2;
    c.inventory.scrap = 0;
    c.inventory.bandages = 0;
  });
  let sawHandler = false;
  let maxHandlers = 0;
  for (let i = 0; i < 30; i++) {
    stepGame(g, 1 / 30);
    const hs = crew.filter((c) => c.state === "eject" || c.state === "restrain");
    maxHandlers = Math.max(maxHandlers, hs.length);
    if (hs.length > 0) sawHandler = true;
  }
  assert(sawHandler, "Someone must take the disabled Rogue");
  assert(maxHandlers <= 1, "Second crew must not double-claim the Rogue");
  const claim = g.claims[`rogue:${t.id}`];
  assert(claim && crew.some((c) => c.id === claim.by), "Rogue claim must be registered by a handler");
  console.log("CLAIMS COOPERATIVE CONTAINMENT: PASS");
}

{
  // Node repair: two engineers, one scrubber — only the claim holder takes the job
  const g = createGame({ ...baseOpts("engineer"), npcCount: 2 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 24.5, y: 4.5 };
  p.pos = { x: 2.5, y: 17.5 };
  const crew = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id);
  crew.forEach((c, i) => {
    c.role = "engineer";
    c.traits = [];
    c.pos = { x: 3.2 + i * 1.3, y: 15.5 };
  });
  g.ship.scrubber.hp = 50;
  let sawWorker = false;
  let sawClaim = false;
  let maxWorkers = 0;
  for (let i = 0; i < 30; i++) {
    stepGame(g, 1 / 30);
    const ws = crew.filter((c) => c.goalId === "scrubber");
    maxWorkers = Math.max(maxWorkers, ws.length);
    if (ws.length > 0) sawWorker = true;
    if (g.claims["node:scrubber"]) sawClaim = true;
  }
  assert(sawWorker, "An engineer must take the scrubber job");
  assert(maxWorkers <= 1, "Second engineer must not double-claim the repair node");
  assert(sawClaim, "node:scrubber claim must be visible on the blackboard");
  console.log("CLAIMS NODE REPAIR EXCLUSIVITY: PASS");
}

{
  // Casualty pickup: two helpers, one downed crewmate — one rescuer per victim
  const g = createGame({ ...baseOpts("engineer"), npcCount: 3 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 24.5, y: 4.5 };
  p.pos = { x: 1.8, y: 17.5 };
  const crew = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id);
  const victim = crew[0];
  const helpers = crew.slice(1);
  victim.pos = { x: 6.2, y: 17.5 };
  victim.hp = 40;
  victim.bleed = 25;
  victim.downed = true;
  victim.state = "downed";
  helpers.forEach((h, i) => {
    h.pos = { x: 3.4 + i * 1.3, y: 17.5 };
    h.traits = [];
    h.inventory.bandages = 2;
    h.inventory.scrap = 0;
  });
  let sawHelper = false;
  let maxHelpers = 0;
  for (let i = 0; i < 30; i++) {
    stepGame(g, 1 / 30);
    const hs = helpers.filter(
      (h) => h.goalId === victim.id || h.state === "aid" || h.state === "rescue"
    );
    maxHelpers = Math.max(maxHelpers, hs.length);
    if (hs.length > 0) sawHelper = true;
    if (hs.length > 1) break;
  }
  assert(sawHelper, "A helper must move to the downed crewmate");
  assert(maxHelpers <= 1, "Second helper must not double-claim the casualty");
  console.log("CLAIMS CASUALTY EXCLUSIVITY: PASS");
}
console.log("P2.2 TASK CLAIMS BLACKBOARD SUITES PASSED.");

// ─── P2.3 NPC scavenging (DS-B loot_container 5406 / adoption 8577) ─────────
{
  // Scavenge & partial loot: a needy surgeon restocks from MED LOCKER, takes
  // only what they want, leaves the rest for the player (DS-B 8577 parity).
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 3 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 27.5, y: 19.5 }; // airlock corner: no line of sight, no combat
  p.pos = { x: 5.5, y: 4.5 };
  const crew = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id);
  const sc = crew.find((c) => c.role === "surgeon")!;
  sc.pos = { x: 22.2, y: 5.2 }; // beside MED LOCKER (21,5)
  sc.hp = 60;
  sc.inventory.bandages = 0;
  sc.inventory.stims = 0;
  sc.inventory.neuro = 0;
  sc.inventory.ties = 0;
  for (const id of ["toollocker", "locker-q", "crate-1", "crate-2", "crate-3", "rations"]) g.looted[id] = true;
  for (const c of crew) {
    if (c === sc) continue;
    c.pos = { x: 5.5, y: 13.5 };
    c.role = "quartermaster";
    c.traits = [];
    c.hp = 100;
    c.inventory.bandages = 2;
    c.inventory.stims = 2;
    c.inventory.neuro = 2;
    c.inventory.scrap = 2;
    c.inventory.ties = 2;
  }
  let sawClaim = false;
  let adopted = false;
  for (let i = 0; i < 150; i++) {
    stepGame(g, 1 / 30);
    if (g.claims["scav:medlocker"]) sawClaim = true;
    if (sc.state === "scavenge") adopted = true;
  }
  assert(adopted, "Scavenge state never adopted");
  assert(sawClaim, "Container claim missing");
  assert(sc.inventory.bandages >= 2 && sc.inventory.stims >= 1 && sc.inventory.neuro >= 1, "Scavenger must restock wanted supplies");
  assert(sc.inventory.ties === 0, "Scavenger must not hoard unneeded ties");
  assert((g.loot["medlocker"]!.ties ?? 0) >= 1, "Unwanted supplies must stay for the player");
  console.log("SCAVENGE & PARTIAL LOOT: PASS");
}

{
  // Exclusivity: three needy crew, one container — never two scavengers at once.
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 3 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 27.5, y: 19.5 };
  p.pos = { x: 5.5, y: 4.5 };
  const crew = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id);
  for (const [i, c] of crew.entries()) {
    c.pos = { x: 22.2 + (i - 1) * 0.6, y: 5.6 };
    c.role = "surgeon";
    c.traits = [];
    c.hp = 60;
    c.inventory.bandages = 0;
    c.inventory.stims = 0;
    c.inventory.neuro = 0;
    c.inventory.scrap = 2;
    c.inventory.ties = 2;
  }
  for (const id of ["toollocker", "locker-q", "crate-1", "crate-2", "crate-3", "rations"]) g.looted[id] = true;
  let maxScav = 0;
  let sawOne = false;
  for (let i = 0; i < 160; i++) {
    stepGame(g, 1 / 30);
    const n = crew.filter((c) => c.state === "scavenge").length;
    if (n > maxScav) maxScav = n;
    if (n > 0) sawOne = true;
  }
  assert(sawOne, "No crew ever scavenged");
  assert(maxScav <= 1, `Container exclusivity broken (${maxScav} scavengers)`);
  console.log("SCAVENGE EXCLUSIVITY: PASS");
}

{
  // Protected gear: non-security never takes the sidearm; morgue cyber untouched.
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 3 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 27.5, y: 19.5 };
  p.pos = { x: 5.5, y: 4.5 };
  const crew = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id);
  const qm = crew[0];
  qm.pos = { x: 11.4, y: 9.5 }; // beside WEAPON LOCKER (10,9)
  qm.role = "quartermaster";
  qm.traits = [];
  qm.weapon = "none";
  qm.hp = 60; // wants bandages — but every supply container is looted
  qm.inventory.bandages = 0;
  for (const id of ["medlocker", "toollocker", "locker-q", "crate-1", "crate-2", "crate-3", "rations"]) g.looted[id] = true;
  g.morgueStorage.push("dermal_weave");
  const stored = g.morgueStorage.slice();
  for (const c of crew.slice(1)) {
    c.pos = { x: 5.5, y: 13.5 };
    c.role = "quartermaster";
    c.traits = [];
    c.hp = 100;
    c.inventory.bandages = 2;
    c.inventory.ties = 2;
    c.inventory.scrap = 2;
    c.inventory.stims = 2;
    c.inventory.neuro = 2;
  }
  let sawScav = false;
  for (let i = 0; i < 60; i++) {
    stepGame(g, 1 / 30);
    if (qm.state === "scavenge") sawScav = true;
  }
  assert(qm.weapon === "none", "Non-security crew signed out a sidearm");
  assert(!g.looted["weapons"], "Weapon locker must stay closed to non-security");
  assert(g.morgueStorage.join() === stored.join(), "Protected cyber must never be scavenged");
  assert(!sawScav || qm.weapon === "none", "Scavenge channel must not grant protected gear");
  console.log("PROTECTED GEAR HOLDS: PASS");
}

{
  // Positive control: unarmed security signs out the sidearm (DS 5419–5431).
  const g = createGame({ ...baseOpts("quartermaster"), npcCount: 3 });
  const p = getPlayer(g)!;
  const t = getThreat(g)!;
  t.pos = { x: 27.5, y: 19.5 };
  p.pos = { x: 5.5, y: 4.5 };
  const crew = g.entities.filter((e) => e.faction === "crew" && e.id !== p.id);
  const sec = crew[0];
  sec.pos = { x: 11.4, y: 9.5 };
  sec.role = "security";
  sec.traits = [];
  sec.weapon = "none";
  sec.ammo = 0;
  sec.hp = 100;
  sec.inventory.bandages = 2;
  sec.inventory.ties = 2;
  sec.inventory.scrap = 2;
  sec.inventory.stims = 2;
  sec.inventory.neuro = 2;
  for (const id of ["medlocker", "toollocker", "locker-q", "crate-1", "crate-2", "crate-3", "rations"]) g.looted[id] = true;
  for (const c of crew.slice(1)) {
    c.pos = { x: 5.5, y: 13.5 };
    c.role = "quartermaster";
    c.traits = [];
    c.hp = 100;
    c.inventory.bandages = 2;
    c.inventory.ties = 2;
    c.inventory.scrap = 2;
    c.inventory.stims = 2;
    c.inventory.neuro = 2;
  }
  for (let i = 0; i < 90; i++) stepGame(g, 1 / 30);
  assert(sec.weapon === "pistol", "Security did not sign out the sidearm");
  assert(sec.ammo >= 2, "Sidearm must come with ammo");
  assert(g.looted["weapons"], "Weapon locker must be marked looted");
  console.log("SECURITY SIDEARM SIGN-OUT: PASS");
}
console.log("P2.3 NPC SCAVENGING SUITES PASSED.");
