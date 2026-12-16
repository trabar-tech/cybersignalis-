import assert from "node:assert/strict";
import { actCrew, decideCrew, decideThreat } from "../src/game/ai";
import { createGame, doQuickChat, getPlayer, getThreat, stepGame } from "../src/game/engine";
import { acousticDistance, canSee, canSeePoint, emitSound } from "../src/game/sim";
import { rescueCandidate } from "../src/game/social";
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

console.log("AI & SYSTEMS REGRESSIONS: ALL PASS");
// ─── M2.11: crew watch/rest schedule and bunk reservations ──────────────────
// A tired engineer walks to a reserved bunk, rests, recovers fatigue, and the
// reservation is released when the rest ends. Other bunks remain available.
{
  const g = createGame({ ...options, role: "quartermaster", npcCount: 2, mutation: 0 });
  const [sleeper, watcher] = crew(g);
  const threat = getThreat(g)!;
  threat.pos = { x: 4.5, y: 17.5 };
  threat.downed = true;
  sleeper.role = "engineer";
  sleeper.traits = ["engineer"];
  sleeper.inventory.bandages = 0;
  sleeper.inventory.ties = 0;
  watcher.pos = { x: 4.5, y: 16.5 };
  watcher.fatigue = 0;
  watcher.inventory.bandages = 0;
  watcher.inventory.ties = 0;
  sleeper.pos = { x: 23.5, y: 16.5 };
  sleeper.fatigue = 90;
  g.ship.scrubber.hp = 100;
  g.ship.reactor.hp = 100;
  g.ship.conduits.forEach((c) => (c.hp = 100));
  g.ship.comms.hp = 100;
  g.triggeredEndings.push("restored"); // the test restores systems for a quiet watch, not an ending

  decideCrew(g, sleeper);
  assert.equal(sleeper.state, "rest", "an exhausted crewmember must enter scheduled rest");
  assert.ok(sleeper.restBunkId, "rest must reserve a specific bunk");
  assert.ok(g.ship.bunkReservations[sleeper.restBunkId], "reservation must be registered");
  const reservedId = sleeper.restBunkId;
  for (let i = 0; i < 30 * 60 && sleeper.state === "rest"; i++) {
    // Advance the real simulation clock: a rest window must actually expire.
    stepGame(g, 1 / 30);
  }
  assert.equal(sleeper.restBunkId, null, "finished rest must release the bunk assignment");
  assert.equal(g.ship.bunkReservations[reservedId], undefined, "finished rest must clear the reservation");
  assert.ok(sleeper.fatigue < 60, `rest should reduce fatigue, got ${sleeper.fatigue.toFixed(1)}`);
  assert.ok(["watch", "patrol"].includes(sleeper.state), `must return to watch, got ${sleeper.state}`);
  console.log("CREW REST & BUNK RESERVATION: PASS");
}

// Two crewmembers starting rest at once never receive the same bunk.
{
  const g = createGame({ ...options, role: "quartermaster", npcCount: 2 });
  const [first, second] = crew(g);
  const threat = getThreat(g)!;
  threat.pos = { x: 4.5, y: 17.5 };
  threat.downed = true;
  for (const c of [first, second]) {
    c.role = "engineer";
    c.traits = ["engineer"];
    c.inventory.ties = 0;
    c.inventory.bandages = 0;
    c.pos = { x: 23.5, y: 16.5 };
    c.fatigue = 85;
    c.shiftSlot = 0; // deliberately force the scheduler to arbitrate
  }
  g.ship.scrubber.hp = 100;
  g.ship.reactor.hp = 100;
  g.ship.conduits.forEach((c) => (c.hp = 100));
  g.ship.comms.hp = 100;
  g.triggeredEndings.push("restored");
  decideCrew(g, first);
  decideCrew(g, second);
  assert.equal(first.state, "rest");
  assert.equal(second.state, "rest");
  assert.notEqual(first.restBunkId, second.restBunkId, "two sleepers must not share one bunk");
  console.log("BUNK RESERVATION EXCLUSIVITY: PASS");
}
