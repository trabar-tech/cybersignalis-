import assert from "node:assert/strict";
import { actCrew, actThreat, decideCrew, decideThreat, updateAdaptiveLearning } from "../src/game/ai";
import {
  createGame,
  doInteract,
  doQuickChat,
  examineAny,
  getPlayer,
  getThreat,
  speedOf,
  startDrag,
  stepGame,
  storeInMorgue,
  useBandage,
} from "../src/game/engine";
import { exportBlueprintJson, isCircleBlocked, validateBlueprintJson } from "../src/game/ship";
import { acousticDistance, canSee, canSeePoint, emitSound, fireSidearm, tuckIn } from "../src/game/sim";
import { dutyPhaseOf, rescueCandidate } from "../src/game/social";
import type { Entity, Game, GameOptions, MemoryEntry } from "../src/game/types";

const options: GameOptions = {
  role: "security",
  npcCount: 3,
  aggression: 1,
  mutation: 0,
  traitSpread: 0,
  scarcity: 1,
  darkness: true,
  adaptiveLearning: false,
};

function make(): Game {
  return createGame(options);
}

function crew(g: Game): Entity[] {
  return g.entities.filter((e) => e.faction === "crew" && e.id !== g.playerId);
}

function memoryOf(e: Entity, g: Game): MemoryEntry {
  return {
    pos: { ...e.pos },
    facing: e.facing,
    t: g.time,
    confidence: 1,
    action: e.state,
    downed: e.downed || e.unconscious,
    dead: e.dead,
    faction: e.faction,
    callsign: e.callsign,
  };
}

// A ghost persists out of sight, but is disproved as soon as its old tile is visibly empty.
{
  const g = make();
  const player = getPlayer(g)!;
  const threat = getThreat(g)!;
  player.pos = { x: 12.5, y: 7.5 };
  threat.pos = { x: 15.5, y: 7.5 };
  threat.downed = true; // keep this sighting stationary during the test
  g.aimPoint = { ...threat.pos };
  stepGame(g, 1 / 30);
  assert.ok(player.memory[threat.id], "direct sight writes a last-seen ghost");

  threat.pos = { x: 4.5, y: 4.5 };
  g.aimPoint = { x: 8.5, y: 7.5 }; // old position now behind the observer
  stepGame(g, 1 / 30);
  assert.ok(player.memory[threat.id], "an unobserved last-seen tile retains its ghost");

  g.aimPoint = { x: 16.5, y: 7.5 };
  stepGame(g, 1 / 30);
  assert.equal(player.memory[threat.id], undefined, "visibly empty last-known tile disproves the ghost");
  console.log("NEGATIVE VISUAL EVIDENCE: PASS");
}

// A radio report contains a snapshot, not Unit 07's new hidden location.
{
  const g = make();
  const [reporter, receiver] = crew(g);
  const threat = getThreat(g)!;
  reporter.role = "quartermaster";
  receiver.role = "quartermaster";
  reporter.traits = [];
  receiver.traits = [];
  reporter.pos = { x: 12.5, y: 7.5 };
  reporter.facing = 0;
  receiver.pos = { x: 24.5, y: 16.5 };
  threat.pos = { x: 14.5, y: 7.5 };
  assert.ok(canSee(g, reporter, threat, false));
  assert.equal(canSee(g, receiver, threat, false), false);

  decideCrew(g, reporter);
  const report = receiver.heardSignals.find((s) => s.label === "RADIO:CONTACT");
  assert.ok(report, "a verified sighting reaches a remote crewmate via radio");
  assert.deepEqual(report.pos, { x: 14.5, y: 7.5 });
  threat.pos = { x: 4.5, y: 17.5 };
  decideCrew(g, receiver);
  assert.equal(receiver.state, "investigate");
  assert.deepEqual(receiver.goal, report.pos, "the goal uses the sighting snapshot");
  decideCrew(g, reporter);
  assert.equal(
    receiver.heardSignals.filter((s) => s.eventId === report.eventId).length,
    1,
    "continuous visual contact does not create duplicate reports"
  );
  threat.pos = { x: 14.5, y: 7.5 };
  decideCrew(g, reporter);
  assert.equal(
    receiver.heardSignals.filter((s) => s.eventId === report.eventId).length,
    1,
    "briefly reacquiring sight does not flood the radio"
  );
  console.log("VERIFIED CONTACT RADIO: PASS");
}

// A calm contact report should lead to caution, not a ship-wide hostile panic.
{
  const g = createGame({ ...options, role: "rogue" });
  const threat = getThreat(g)!;
  const [reporter, receiver] = crew(g);
  threat.pos = { x: 14.5, y: 7.5 };
  threat.gesture = 3;
  reporter.pos = { x: 12.5, y: 7.5 };
  reporter.facing = 0;
  receiver.pos = { x: 24.5, y: 16.5 };
  receiver.role = "quartermaster";
  receiver.traits = [];
  decideCrew(g, reporter);
  assert.ok(receiver.heardSignals.some((s) => s.label === "RADIO:CONTACT CALM"));
  const hostility = receiver.hostileScore;
  decideCrew(g, receiver);
  assert.equal(receiver.hostileScore, hostility, "a non-hostile report must not imply an attack");
  console.log("NON-HOSTILE CONTACT RADIO: PASS");
}

// A report is spent immediately when its last position is already in view.
{
  const g = make();
  const receiver = crew(g)[0];
  receiver.role = "quartermaster";
  receiver.traits = [];
  receiver.pos = { x: 12.5, y: 7.5 };
  receiver.facing = 0;
  getThreat(g)!.pos = { x: 4.5, y: 17.5 };
  receiver.heardSignals.push({
    id: 900,
    eventId: 900,
    pos: { x: 15.5, y: 7.5 },
    t: g.time,
    label: "RADIO:CONTACT",
    strength: 0.75,
    sourceId: "threat",
    sourceFaction: "threat",
    handled: false,
    relayed: true,
  });
  assert.ok(canSeePoint(g, receiver, receiver.heardSignals[0].pos));
  decideCrew(g, receiver);
  assert.equal(receiver.heardSignals[0].handled, true);
  assert.notEqual(receiver.state, "investigate", "an empty visible radio location must not trigger a search");
  console.log("DISPROVED RADIO CONTACT: PASS");
}

// A direct sound and relayed radio message share one root event, never multiplying.
{
  const g = make();
  const [reporter, receiver, remote] = crew(g);
  const threat = getThreat(g)!;
  for (const e of [reporter, receiver, remote]) {
    e.role = "quartermaster";
    e.traits = [];
    e.facing = 0;
  }
  threat.pos = { x: 12.5, y: 7.5 };
  reporter.pos = { x: 15.5, y: 7.5 };
  receiver.pos = { x: 16.5, y: 7.5 };
  remote.pos = { x: 24.5, y: 16.5 };
  assert.equal(canSee(g, reporter, threat, false), false);

  emitSound(g, threat.pos, threat, 10, "GUNSHOT");
  const eventId = reporter.heardSignals[0]?.eventId;
  assert.ok(eventId);
  decideCrew(g, reporter);
  decideCrew(g, receiver);
  for (const e of [reporter, receiver, remote]) {
    assert.equal(
      e.heardSignals.filter((s) => s.eventId === eventId).length,
      1,
      `one sound event produces at most one clue for ${e.name}`
    );
  }
  assert.equal(remote.heardSignals[0]?.relayed, true);
  console.log("RADIO EVENT DEDUPLICATION: PASS");
}

// Bulkheads attenuate a sound instead of broadcasting its source across the ship.
{
  const g = make();
  const threat = getThreat(g)!;
  const receiver = crew(g)[0];
  threat.pos = { x: 4.5, y: 4.5 };
  receiver.pos = { x: 24.5, y: 4.5 };
  const measured = acousticDistance(g, threat.pos, receiver.pos);
  assert.ok(measured > 21, "bulkheads add acoustic distance beyond direct range 20");
  emitSound(g, threat.pos, threat, 21, "GUNSHOT");
  assert.equal(receiver.heardSignals.length, 0, "muffled event outside range creates no clue");
  console.log("BULKHEAD SOUND ATTENUATION: PASS");
}

// Downed actors retain the specified half-sized view, not a doubly-halved view.
{
  const g = make();
  const player = getPlayer(g)!;
  player.pos = { x: 10.5, y: 7.5 };
  player.facing = 0;
  player.downed = true;
  assert.ok(canSeePoint(g, player, { x: 14.5, y: 7.5 }));
  assert.equal(canSeePoint(g, player, { x: 16.5, y: 7.5 }), false);
  console.log("DOWNED VIEW RANGE: PASS");
}

// An armed NPC loses its line of fire when Unit 07 breaks sight.
{
  const g = make();
  const officer = crew(g)[0];
  const threat = getThreat(g)!;
  officer.role = "security";
  officer.weapon = "pistol";
  officer.ammo = 5;
  officer.focus = 0.9;
  officer.state = "fight";
  officer.pos = { x: 24.5, y: 16.5 };
  threat.pos = { x: 4.5, y: 4.5 };
  officer.memory[threat.id] = {
    ...memoryOf(threat, g),
    pos: { x: 23.5, y: 16.5 },
  };
  actCrew(g, officer, 1 / 30);
  assert.equal(officer.state, "flee");
  assert.equal(officer.ammo, 5, "security cannot fire at a hidden live coordinate");
  assert.equal(officer.focus, 0);
  console.log("LINE-OF-FIRE DISCIPLINE: PASS");
}

// Rescuers search only confirmed sight or last-seen locations, never hidden live positions.
{
  const g = make();
  const [rescuer, casualty] = crew(g);
  const threat = getThreat(g)!;
  rescuer.role = "quartermaster";
  rescuer.traits = [];
  rescuer.pos = { x: 24.5, y: 16.5 };
  casualty.pos = { x: 4.5, y: 4.5 };
  casualty.downed = true;
  casualty.hp = 10;
  threat.pos = { x: 12.5, y: 10.5 };
  assert.equal(rescueCandidate(g, rescuer, threat), undefined);

  casualty.pos = { x: 4.5, y: 4.5 };
  rescuer.memory[casualty.id] = {
    ...memoryOf(casualty, g),
    pos: { x: 23.5, y: 16.5 },
    downed: true,
  };
  const lead = rescueCandidate(g, rescuer, threat);
  assert.deepEqual(lead?.pos, { x: 23.5, y: 16.5 });
  decideCrew(g, rescuer);
  assert.equal(rescuer.state, "rescue");
  assert.deepEqual(rescuer.goal, lead?.pos);
  rescuer.pos = { ...lead!.pos };
  actCrew(g, rescuer, 1 / 30);
  assert.equal(casualty.draggedBy, null, "the rescuer does not teleport to the hidden casualty");
  assert.equal(rescuer.memory[casualty.id], undefined, "searching the empty spot invalidates the stale lead");
  console.log("HONEST CASUALTY SEARCH: PASS");
}

// A Threat searches a verified empty room once, then resumes patrol.
{
  const g = make();
  const threat = getThreat(g)!;
  const lastPos = { x: 4.5, y: 4.5 };
  threat.pos = { x: 24.5, y: 4.5 };
  for (const e of g.entities) {
    if (e.faction === "crew") e.pos = { x: 4.5, y: 17.5 };
  }
  threat.memory = {};
  g.time = 2;
  threat.sweepOrigin = { pos: lastPos, t: 1 };
  decideThreat(g, threat);
  assert.ok(threat.sweepPoints?.length);
  assert.ok(threat.goalId?.startsWith("sweep:"));
  const count = threat.sweepPoints!.length;
  for (let i = 0; i < count; i++) {
    threat.pos = { ...threat.sweepPoints![i] };
    g.time += 0.35;
    decideThreat(g, threat);
  }
  assert.equal(threat.sweepUntil, undefined, "all visited anchors finish the sweep");
  assert.equal(threat.sweepHandledAt, 1);
  decideThreat(g, threat);
  assert.equal(threat.sweepUntil, undefined, "the same sighting cannot start an endless sweep");
  assert.equal(threat.goalId, "patrol", "a completed sweep replaces the stale target goal");
  console.log("FINITE THREAT ROOM SWEEP: PASS");
}

// Sound pursuit persists until the old signal position is actually checked.
{
  const g = make();
  const player = getPlayer(g)!;
  const threat = getThreat(g)!;
  threat.pos = { x: 12.5, y: 7.5 };
  threat.facing = Math.PI;
  player.pos = { x: 15.5, y: 7.5 };
  assert.equal(canSee(g, threat, player, false), false);
  emitSound(g, player.pos, player, 10, "GUNSHOT");
  decideThreat(g, threat);
  const snapshot = { ...threat.goal! };
  assert.ok(threat.goalId?.startsWith("sound:"));
  player.pos = { x: 4.5, y: 17.5 };
  decideThreat(g, threat);
  assert.deepEqual(threat.goal, snapshot, "sound investigation ignores hidden live movement");
  threat.pos = { ...snapshot };
  decideThreat(g, threat);
  assert.equal(threat.investigateSignalId, null, "checking the source consumes the sound clue");
  assert.equal(threat.goalId?.startsWith("sound:"), false);
  console.log("SOUND INVESTIGATION COMPLETION: PASS");
}

// A crew member who verifies the sound source reacts to the actor, not an empty noise.
{
  const g = make();
  const investigator = crew(g)[0];
  const threat = getThreat(g)!;
  investigator.role = "quartermaster";
  investigator.traits = [];
  investigator.pos = { x: 15.5, y: 7.5 };
  investigator.facing = 0; // looking away from Unit 07
  threat.pos = { x: 12.5, y: 7.5 };
  emitSound(g, threat.pos, threat, 10, "GUNSHOT");
  decideCrew(g, investigator);
  assert.equal(investigator.state, "investigate");
  investigator.pos = { x: 12.8, y: 7.5 };
  actCrew(g, investigator, 1 / 30);
  assert.notEqual(investigator.state, "investigate", "seeing Unit 07 interrupts the noise search");
  assert.equal(investigator.investigateSignalId, null);
  assert.equal(
    g.log.some((entry) => entry.text.includes("Reached the noise. No visual contact")),
    false,
    "a visible source must not produce a false no-contact report"
  );
  console.log("INVESTIGATION FINDS SOURCE: PASS");
}

// Restraints and hostile-crew avoidance require sight, not hidden live positions.
{
  const g = make();
  const worker = crew(g)[0];
  const threat = getThreat(g)!;
  worker.pos = { x: 24.5, y: 16.5 };
  worker.inventory.ties = 1;
  worker.state = "restrain";
  worker.goalId = threat.id;
  worker.goal = { x: 23.5, y: 16.5 };
  threat.pos = { x: 4.5, y: 4.5 };
  threat.downed = true;
  worker.memory[threat.id] = {
    ...memoryOf(threat, g),
    pos: { x: 23.5, y: 16.5 },
    downed: true,
  };
  worker.pos = { x: 23.5, y: 16.5 };
  actCrew(g, worker, 1 / 30);
  assert.equal(threat.restrained, false, "an unseen subject cannot be zip-tied through a wall");
  assert.equal(worker.inventory.ties, 1);
  assert.equal(worker.memory[threat.id], undefined);

  const shooter = crew(g)[1];
  shooter.crewDistrust = 0.9;
  shooter.weapon = "pistol";
  shooter.pos = { x: 14.5, y: 7.5 };
  worker.pos = { x: 12.5, y: 7.5 };
  worker.facing = 0;
  worker.role = "quartermaster";
  worker.traits = [];
  decideCrew(g, worker);
  assert.equal(worker.goalId, "avoid-armed", "witnesses avoid a visible unsafe shooter");
  shooter.pos = { x: 4.5, y: 4.5 };
  worker.goal = null;
  worker.goalId = null;
  worker.state = "idle";
  decideCrew(g, worker);
  assert.notEqual(worker.goalId, "avoid-armed", "unseen shooters cannot repel others remotely");
  console.log("PHYSICAL CONFIRMATION FOR CONTAINMENT: PASS");
}

// A surgeon can preserve a corpse, but drops it if Unit 07 visibly closes in.
{
  const g = make();
  const [surgeon, body] = crew(g);
  const threat = getThreat(g)!;
  surgeon.role = "surgeon";
  surgeon.traits = ["surgeon"];
  surgeon.pos = { x: 13.5, y: 7.5 };
  surgeon.facing = 0;
  surgeon.state = "morgue";
  surgeon.goalId = `morgue:${body.id}`;
  surgeon.goal = { x: 27.5, y: 4.5 };
  body.dead = true;
  body.downed = true;
  body.draggedBy = surgeon.id;
  body.pos = { x: 13.5, y: 7.5 };
  threat.pos = { x: 15.5, y: 7.5 };
  decideCrew(g, surgeon);
  assert.equal(body.draggedBy, null, "visible close threat makes the surgeon release the body");
  assert.equal(surgeon.state, "flee");
  console.log("SURGEON RELEASES BODY UNDER THREAT: PASS");
}


// ─── M2.10: comms relay mast gates crew radio and is an engineer duty ───────
// An engineer leaves other work to repair a failing relay mast.
{
  const g = createGame({ ...options, role: "quartermaster", npcCount: 1, mutation: 0 });
  const engineer = crew(g)[0];
  const player = getPlayer(g)!;
  const threat = getThreat(g)!;
  player.pos = { x: 24.5, y: 16.5 };
  threat.pos = { x: 4.5, y: 17.5 };
  threat.downed = true;
  engineer.role = "engineer";
  engineer.traits = ["engineer"];
  engineer.inventory.ties = 0;
  engineer.inventory.bandages = 0;
  g.ship.scrubber.hp = 100;
  g.ship.reactor.hp = 100;
  g.ship.conduits.forEach((c) => (c.hp = 100));
  g.ship.comms.hp = 30;
  engineer.pos = { x: 6.5, y: 2.5 };
  decideCrew(g, engineer);
  assert.equal(engineer.state, "work");
  assert.equal(engineer.goalId, "comms");
  for (let i = 0; i < 30 * 20 && g.ship.comms.hp < 100; i++) actCrew(g, engineer, 1 / 30);
  assert.equal(g.ship.comms.hp, 100, "engineer must finish the comms repair channel");
  console.log("ENGINEER COMMS REPAIR: PASS");
}

// Relay health gates contact reports: dead = silence, degraded = short range.
{
  const g = createGame({ ...options, role: "quartermaster" });
  const [reporter, receiver, nearby] = crew(g);
  const threat = getThreat(g)!;
  reporter.role = "quartermaster";
  reporter.traits = [];
  receiver.role = "quartermaster";
  receiver.traits = [];
  nearby.role = "quartermaster";
  nearby.traits = [];
  reporter.pos = { x: 12.5, y: 7.5 };
  reporter.facing = 0;
  receiver.pos = { x: 24.5, y: 16.5 };
  nearby.pos = { x: 8.5, y: 7.5 };
  nearby.facing = Math.PI;
  threat.pos = { x: 14.5, y: 7.5 };
  assert.ok(canSee(g, reporter, threat, false));
  assert.equal(canSee(g, receiver, threat, false), false);
  assert.equal(canSee(g, nearby, threat, false), false);

  g.ship.comms.hp = 0;
  decideCrew(g, reporter);
  assert.equal(receiver.heardSignals.length, 0, "dead relay carries no contact report");
  assert.equal(nearby.heardSignals.length, 0, "dead relay carries no contact report");
  reporter.contactSeen = false;
  reporter.contactReportedAt = undefined;

  g.ship.comms.hp = 100;
  decideCrew(g, reporter);
  assert.ok(receiver.heardSignals.some((s) => s.label === "RADIO:CONTACT"), "healthy relay sends reports across the hull");
  receiver.heardSignals.length = 0;
  nearby.heardSignals.length = 0;
  reporter.contactSeen = false;
  reporter.contactReportedAt = undefined;

  g.ship.comms.hp = 40;
  decideCrew(g, reporter);
  assert.equal(receiver.heardSignals.length, 0, "degraded relay does not reach a distant crewmate");
  assert.ok(nearby.heardSignals.some((s) => s.label === "RADIO:CONTACT"), "degraded relay still reaches a nearby crewmate");
  console.log("COMMS RELAY RADIO GATING: PASS");
}

// With the relay dead, player crew quick-chat returns static instead of a report.
{
  const g = createGame({ ...options, role: "engineer" });
  const p = getPlayer(g)!;
  g.ship.comms.hp = 0;
  p.quickChatCd = 0;
  doQuickChat(g, 0);
  assert.ok(g.log.some((entry) => entry.text.includes("[STATIC:")), "offline relay turns radio quick-chat into static");
  assert.equal(
    g.log.some((entry) => entry.text.includes("Conduit integrity falling")),
    false,
    "offline relay blocks the radio line"
  );
  console.log("PLAYER RADIO OFFLINE: PASS");
}

// ─── M3.0: 11 hands, duty shifts, sabotage, 5-tactic rotation & bug fixes ───

// 11-NPC manifest spawns 11 unique, unobstructed crew with persistent name-keyed looks.
{
  for (const role of ["security", "engineer", "surgeon", "quartermaster", "rogue"] as const) {
    const g = createGame({ ...options, role, npcCount: 11 });
    const npcs = crew(g);
    assert.equal(npcs.length, 11, `${role} run must spawn 11 crew NPCs`);
    const names = new Set(g.entities.filter((e) => e.faction === "crew").map((e) => e.name));
    assert.equal(
      names.size,
      role === "rogue" ? 11 : 12,
      `${role} run must have strictly unique crew names`
    );
    const watches = new Set(npcs.map((e) => e.dutyWatch));
    assert.equal(watches.size, 3, "11 NPCs must span alpha, beta, and gamma watches");
    for (const e of g.entities) {
      assert.equal(
        isCircleBlocked(g.map, g.barricades, e.pos.x, e.pos.y),
        false,
        `${e.name} spawned inside a blocked tile`
      );
    }
  }
  const gA = createGame({ ...options, role: "security", npcCount: 11 });
  const gB = createGame({ ...options, role: "rogue", npcCount: 11 });
  const vA = gA.entities.find((e) => e.name === "I. VASQUEZ")!;
  const vB = gB.entities.find((e) => e.name === "I. VASQUEZ")!;
  assert.deepEqual(vA.look, vB.look, "identity look must stay consistent across shifts");
  assert.deepEqual(vA.bio, vB.bio, "identity bio must stay consistent across shifts");
  console.log("ELEVEN HANDS & UNIQUE IDENTITY: PASS");
}

// Rotating duty shifts: WATCH / MESS / REST rotate every 60s, insomniacs skip REST, and REST recovers fatigue.
{
  const g = createGame({ ...options, role: "security", npcCount: 3 });
  const c = crew(g)[0];
  c.role = "quartermaster";
  c.traits = [];
  c.dutyWatch = "alpha";
  c.fatigue = 50;
  c.stress = 30;
  getThreat(g)!.pos = { x: 4.5, y: 17.5 };
  assert.equal(dutyPhaseOf(c, 0), "watch");
  assert.equal(dutyPhaseOf(c, 60), "mess");
  assert.equal(dutyPhaseOf(c, 120), "rest");
  c.traits = ["insomniac"];
  assert.equal(dutyPhaseOf(c, 120), "watch", "insomniacs skip REST");
  c.traits = [];
  g.time = 120;
  decideCrew(g, c);
  assert.equal(c.state, "rest");
  assert.ok(c.goal);
  c.pos = { ...c.goal! };
  const f0 = c.fatigue;
  const s0 = c.stress;
  for (let i = 0; i < 30; i++) actCrew(g, c, 1 / 30);
  assert.ok(c.fatigue < f0 - 4, "resting in a bunk recovers fatigue");
  assert.ok(c.stress < s0 - 2, "resting in a bunk lowers stress");
  // Watch bell fires across the 60s boundary
  g.time = 59.98;
  stepGame(g, 1 / 30);
  assert.ok(g.log.some((l) => l.text.includes("Watch bell W02")), "watch bell PA must announce rotation");
  console.log("ROTATING DUTY SHIFTS: PASS");
}

// Degraded comms (21-60%) stops one-hop relaySignal and gates player quick-chat rally range.
{
  const g = createGame({ ...options, role: "quartermaster", npcCount: 3 });
  const [reporter, nearby, far] = crew(g);
  const threat = getThreat(g)!;
  for (const e of [reporter, nearby, far]) {
    e.role = "quartermaster";
    e.traits = [];
    e.facing = 0;
  }
  threat.pos = { x: 10.5, y: 7.5 };
  reporter.pos = { x: 13.5, y: 7.5 };
  nearby.pos = { x: 20.5, y: 7.5 }; // outside 8m gunshot from 10.5, inside 12m of reporter
  far.pos = { x: 24.5, y: 16.5 };
  g.ship.comms.hp = 45; // degraded: <= 60
  emitSound(g, threat.pos, threat, 8, "GUNSHOT");
  assert.equal(reporter.heardSignals.length, 1);
  assert.equal(nearby.heardSignals.length, 0);
  decideCrew(g, reporter);
  assert.equal(nearby.heardSignals.length, 0, "degraded relay must block one-hop sound relays");

  // Player plea rally only reaches crew within 12 tiles when degraded
  const p = getPlayer(g)!;
  p.pos = { x: 4.5, y: 4.5 };
  nearby.role = "security";
  nearby.pos = { x: 8.5, y: 4.5 };
  far.role = "security";
  far.pos = { x: 24.5, y: 16.5 };
  far.goalId = null;
  nearby.goalId = null;
  p.quickChatCd = 0;
  doQuickChat(g, 2); // plea
  assert.equal(nearby.goalId, "rally", "nearby security hears degraded-range plea");
  assert.notEqual(far.goalId, "rally", "distant security cannot hear degraded-range plea");
  console.log("DEGRADED RELAY HOP & QUICK-CHAT RANGE: PASS");
}

// 5-tactic adaptive sliding window actually rotates oldest out without thrashing; LURE_SKEPTIC & SIGNAL_CUTTER work.
{
  const g = createGame({ ...options, adaptiveLearning: true, aggression: 1 });
  const threat = getThreat(g)!;
  const player = getPlayer(g)!;
  for (const e of g.entities) {
    if (e.faction === "crew") e.pos = { x: 24.5, y: 16.5 };
  }
  threat.pos = { x: 7.5, y: 3.5 };
  g.adaptive.learned = ["FAVOURED_SHELTER", "BREACH_DOCTRINE", "BALLISTIC_WEAVE"];
  g.adaptive.radioReports = 3;
  updateAdaptiveLearning(g, 1 / 30);
  assert.deepEqual(
    g.adaptive.learned,
    ["BREACH_DOCTRINE", "BALLISTIC_WEAVE", "SIGNAL_CUTTER"],
    "4th adaptation must evict the oldest slot"
  );
  const logLen = g.log.length;
  for (let i = 0; i < 10; i++) updateAdaptiveLearning(g, 1 / 30);
  assert.equal(g.log.length, logLen, "adaptive window must not thrash on subsequent ticks");

  // SIGNAL_CUTTER makes idle AI Unit 07 sabotage the Bridge comms relay
  g.ship.comms.hp = 60;
  threat.memory = {};
  threat.heardSignals = [];
  decideThreat(g, threat);
  assert.equal(threat.state, "sabotage");
  actThreat(g, threat, 1 / 30);
  assert.ok(g.ship.comms.hp <= 20, `expected relay sabotaged <=20, got ${g.ship.comms.hp}`);

  // LURE_SKEPTIC rotates in and ignores SCRAP LURE
  g.adaptive.luresChased = 2;
  updateAdaptiveLearning(g, 1 / 30);
  assert.ok(g.adaptive.learned.includes("LURE_SKEPTIC"));
  assert.equal(g.adaptive.learned.length, 3);
  threat.pos = { x: 12.5, y: 7.5 };
  threat.facing = Math.PI;
  player.pos = { x: 16.5, y: 7.5 };
  emitSound(g, player.pos, player, 8.5, "SCRAP LURE");
  decideThreat(g, threat);
  assert.notEqual(threat.goalId?.startsWith("sound:"), true, "LURE_SKEPTIC must ignore scrap lures");
  console.log("FIVE-TACTIC ADAPTIVE ROTATION & SABOTAGE: PASS");
}

// Player Unit 07 can channel-sabotage the comms relay with E.
{
  const g = createGame({ ...options, role: "rogue" });
  const p = getPlayer(g)!;
  p.pos = { x: 7.5, y: 3.2 };
  g.ship.comms.hp = 64;
  doInteract(g);
  assert.equal(p.workKind, "sabotage");
  for (let i = 0; i < 45; i++) stepGame(g, 1 / 30);
  assert.ok(g.ship.comms.hp <= 20, `rogue channel sabotage must sever relay, got ${g.ship.comms.hp}`);
  console.log("ROGUE RELAY SABOTAGE: PASS");
}

// Integrity fixes: carry speed > drag speed, carried cleared on drop, crew tuck-in != threat kindness,
// bandage still stops bleed with 0-scrap fracture, morgue != ejected in Examine, friendly-fire in Examine,
// and blueprint JSON validator accepts current hull and rejects broken hulls.
{
  const g = createGame({ ...options, role: "engineer" });
  const p = getPlayer(g)!;
  const [v, shooter] = crew(g);
  v.downed = true;
  v.unconscious = true;
  v.pos = { ...p.pos };
  startDrag(g, v.id, false);
  const dragSpd = speedOf(g, p);
  startDrag(g, v.id, false); // release
  startDrag(g, v.id, true); // carry
  const carrySpd = speedOf(g, p);
  assert.ok(carrySpd > dragSpd, `carry (${carrySpd}) must be faster than drag (${dragSpd})`);
  startDrag(g, v.id, false); // release
  assert.equal(v.draggedBy, null);
  assert.equal(v.carried, false, "releasing a carried body must clear carried flag");

  // Crew tuck-in must not grant rememberedKindness toward Unit 07
  v.rememberedKindness = false;
  tuckIn(g, p, v);
  assert.equal(v.rememberedKindness, false, "crew tuck-in must not set Unit 07 kindness");

  // Bandage with unsplinted fracture and 0 scrap still stops bleeding
  p.inventory.scrap = 0;
  p.inventory.bandages = 1;
  p.bleed = 35;
  p.wounds = [
    { id: 1, part: "legL", kind: "fracture", severity: 45, bandaged: false, t: 0 },
    { id: 2, part: "torso", kind: "laceration", severity: 30, bandaged: false, t: 0 },
  ];
  useBandage(g);
  assert.equal(p.bleed, 0, "bandage must still staunch bleeding when out of scrap for a splint");
  assert.equal(p.wounds[0].splint, undefined, "fracture remains unsplinted without scrap");
  assert.equal(p.wounds[1].bandaged, true, "laceration is dressed");

  // Friendly-fire blame is surfaced in Examine
  shooter.weapon = "pistol";
  shooter.ammo = 4;
  shooter.pos = { x: p.pos.x + 1, y: p.pos.y };
  p.facing = 0;
  fireSidearm(g, shooter, p, 1, 10, 10);
  const shooterRep = examineAny(g, { kind: "entity", id: shooter.id })!;
  assert.ok(
    shooterRep.body.some((line) => line.includes("Drawn on colleagues: 1")),
    "Examine must display friendly-fire blame"
  );

  // Morgue body displays IN MORGUE rather than EJECTED
  v.dead = true;
  assert.equal(storeInMorgue(g, p, v), true);
  assert.equal(v.inMorgue, true);
  const morgueRep = examineAny(g, { kind: "entity", id: v.id })!;
  assert.equal(morgueRep.title, "IN MORGUE");

  // Blueprint JSON validator
  const good = validateBlueprintJson(exportBlueprintJson());
  assert.equal(good.ok, true, `current hull JSON should validate: ${good.errors.join("; ")}`);
  const bad = validateBlueprintJson('{"width":10,"height":10,"rows":["##########"],"rooms":[]}');
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 2);
  const leakyRows = [
    "###.####",
    "#......#",
    "#......#",
    "#......#",
    "#......#",
    "#......#",
    "#......#",
    "########",
  ];
  const leaky = validateBlueprintJson(
    JSON.stringify({ width: 8, height: 8, rows: leakyRows, rooms: [{ id: "bridge" }], doors: [] })
  );
  assert.equal(leaky.ok, false);
  assert.ok(leaky.errors.some((e) => e.includes("Outer perimeter")));
  console.log("M3.0 INTEGRITY & BLUEPRINT VALIDATOR: PASS");
}

// 11-NPC full-shift stress smoke test (no wall clipping, no NaN, no crashes)
{
  const g = createGame({
    role: "security",
    npcCount: 11,
    aggression: 1.1,
    mutation: 1.1,
    traitSpread: 1.3,
    scarcity: 1.1,
    darkness: true,
    adaptiveLearning: true,
  });
  for (let i = 0; i < 30 * 65 && !g.ending; i++) {
    stepGame(g, 1 / 30);
    g.sfxQueue.length = 0;
    for (const e of g.entities) {
      if (e.ejected) continue;
      assert.ok(Number.isFinite(e.pos.x) && Number.isFinite(e.pos.y));
      assert.equal(isCircleBlocked(g.map, {}, e.pos.x, e.pos.y, 0.1), false, `${e.name} clipped wall`);
    }
  }
  console.log(`ELEVEN-HAND STRESS RUN: PASS (t=${g.time.toFixed(1)}s, adapt=[${g.adaptive.learned.join(",")}])`);
}

console.log("AI & SYSTEMS REGRESSIONS: ALL PASS");