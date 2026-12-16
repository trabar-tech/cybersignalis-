// ─── HOLLOW VESSEL · Crew GOAP, 4-rung psychology & Threat AI ────────────────
// Implements [[03_AI_GOAP_&_Reactions]]

import { clamp, CYBERWARE, dist } from "./catalog";
import type { LootKey, Prop } from "./types";
import {
  AIRLOCK_PANEL_POS,
  AIRLOCK_STAND_POS,
  PROPS,
  ROOMS,
  barricadeKey,
  isInAirlock,
  roomAnchor,
  roomAt,
  roomName,
} from "./ship";
import {
  canSee,
  canSeePoint,
  emitSound,
  fireSidearm,
  floatText,
  focusTime,
  followGoal,
  getThreat,
  claimTask,
  clearClaims,
  npcWants,
  takeContainerLoot,
  hesitationRung,  moveEntity,
  nearestBed,
  nearestDoor,
  nearestEntity,
  placeBarricade,
  pushSfx,
  radioOnline,
  radioReach,
  radioShipWide,
  registerHostile,
  registerNonHostile,
  sabotageRelay,
  safestRoom,
  say,
  getPlayer,
  startAirlockCycle,
  storeInMorgue,
  throwTarget,
  toast,
  tuckIn,
} from "./sim";
import {
  carriedBy,
  casualtyLead,
  combatScore,
  dropCarry,
  dutyBunkPos,
  dutyMessSeat,
  dutyPhaseOf,
  dutyStationRoom,
  missingAllyLead,
  rescueCandidate,
  startCarryNPC,
  witnessReactions,
} from "./social";
import { isBlocked, lineOfSight } from "./ship";
import type { Entity, Game, HeardSignal, LearnedAdaptation, RoomId, Vec } from "./types";

// ─── adaptive learning (Alien: Isolation hook) ───────────────────────────────
const TRAIT_LINES: Record<string, string[]> = {
  brave: ["[STATUS: I can handle this. Keep moving.]", "[STATUS: I've faced worse than a tall shadow.]"],
  cowardly: ["[PLEA: I didn't sign up for this!]", "[STATUS: Why is it always my corridor?!]"],
  paranoid: ["[STATUS: I heard it in the vents. I KNOW I did.]", "[STATUS: The ghosts are real. Count them.]"],
  clumsy: ["[STATUS: Sorry — dropped my— never mind.]", "[STATUS: Who put that crate there?!]"],
  loyal: ["[STATUS: Nobody gets left behind on my watch.]", "[STATUS: Stay close. I've got you.]"],
  greedy: ["[STATUS: That locker is mine. Back off.]", "[STATUS: Finders keepers, little one.]"],
  insomniac: ["[STATUS: Sleep is for the dead. Watch the door.]", "[STATUS: Third night without sleep. Eyes still work.]"],
  surgeon: ["[STATUS: Hold still and let me look at that.]", "[STATUS: I can stitch anything. Anything.]"],
  engineer: ["[STATUS: If it hums, I can fix it.]", "[STATUS: Give me a wrench and ten minutes.]"],
};

function traitBark(g: Game, e: Entity): string | null {
  for (const t of e.traits) {
    const lines = TRAIT_LINES[t];
    if (lines && g.rng.chance(0.55)) return g.rng.pick(lines);
  }
  return null;
}

function isHostileReport(signal: HeardSignal): boolean {
  if (/CONTACT CALM/i.test(signal.label)) return false;
  return /GUNSHOT|BREACH|SABOTAGE|SEAL IMPACT|AIRLOCK KLAXON|EXPLOSION|GLASS BREAK|CONTACT/i.test(signal.label);
}

function selectSignal(g: Game, e: Entity): HeardSignal | undefined {
  const ignoreLures = e.faction === "threat" && g.adaptive.learned.includes("LURE_SKEPTIC");
  for (const signal of e.heardSignals) {
    if (
      !signal.handled &&
      ((signal.label.startsWith("RADIO:") && canSeePoint(g, e, signal.pos)) ||
        (ignoreLures && signal.label === "SCRAP LURE"))
    ) {
      signal.handled = true;
    }
  }
  return e.heardSignals
    .filter(
      (s) =>
        !s.handled &&
        g.time - s.t < 10 &&
        s.strength >= 0.12
    )
    .sort((a, b) => {
      const priority = (s: HeardSignal) =>
        (isHostileReport(s) ? 2 : 0) + (s.sourceFaction === "threat" ? 0.6 : 0) + s.strength;
      return priority(b) - priority(a);
    })[0];
}

/** Relay one verified loud report through crew radio without creating a ping-pong. */
function relaySignal(g: Game, source: Entity, signal: HeardSignal) {
  if (signal.relayed || signal.strength < 0.42 || signal.label.startsWith("RADIO:")) return;
  if (!isHostileReport(signal) && signal.sourceFaction !== "threat") return;
  // One-hop relays require a healthy relay mast (> 60%); degraded comms only carry direct short-range calls.
  if (!radioShipWide(g)) return;
  signal.relayed = true;
  for (const ally of g.entities) {
    if (ally.id === source.id || ally.id === g.playerId || ally.faction !== "crew" || ally.dead || ally.downed) continue;
    if (!radioReach(g, source.pos, ally.pos)) continue;
    if (ally.heardSignals.some((s) => s.eventId === signal.eventId)) continue;
    ally.heardSignals.push({
      ...signal,
      id: g.nextId++,
      t: g.time,
      label: `RADIO:${signal.label}`,
      strength: signal.strength * 0.72,
      handled: false,
      relayed: true,
    });
    if (ally.heardSignals.length > 8) ally.heardSignals.shift();
  }
}

/** A crew member radios a verified sighting once per contact, not live tracking. */
function reportContact(g: Game, observer: Entity, threat: Entity) {
  if (!radioOnline(g)) return;
  observer.contactReportedAt = g.time;
  const calm = threat.gesture > 0 || hesitationRung(observer) === "COMPLY";
  if (!calm && g.config.adaptiveLearning && !g.adaptive.learned.includes("SIGNAL_CUTTER")) {
    g.adaptive.radioReports++;
  }
  const label = calm ? "RADIO:CONTACT CALM" : "RADIO:CONTACT";
  const point = { ...threat.pos };
  const eventId = g.nextId++;
  const room = roomName(roomAt(point.x, point.y));
  say(
    g,
    observer.name,
    calm
      ? `[REPORT: Unit 07 standing down in ${room}. Hold your fire.]`
      : `[ALERT: Visual on Unit 07 in ${room}. Last confirmed position sent.]`,
    calm ? "confused" : "alert",
    "RADIO",
    observer.id
  );
  for (const ally of g.entities) {
    if (
      ally.id === observer.id ||
      ally.id === g.playerId ||
      ally.faction !== "crew" ||
      ally.dead ||
      ally.downed ||
      canSee(g, ally, threat, false) ||
      !radioReach(g, observer.pos, ally.pos)
    ) {
      continue;
    }
    ally.heardSignals.push({
      id: g.nextId++,
      eventId,
      pos: { ...point },
      t: g.time,
      label,
      strength: 0.75,
      sourceId: threat.id,
      sourceFaction: "threat",
      handled: false,
      relayed: true,
    });
    if (ally.heardSignals.length > 8) ally.heardSignals.shift();
  }
}

function unlockAdaptation(g: Game, id: LearnedAdaptation, msg: string) {
  if (!g.config.adaptiveLearning) return;
  if (g.adaptive.learned.includes(id)) return;
  // Sliding window: a fresh tactic displaces the oldest adaptation.
  if (g.adaptive.learned.length >= 3) {
    const dropped = g.adaptive.learned.shift()!;
    g.adaptive.learned.push(id);
    say(g, "SHIP", `[TELEMETRY: Unit 07 abandons ${dropped.replace(/_/g, " ")} for ${id.replace(/_/g, " ")} — ${msg}]`, "status", "SHIP");
    toast(g, `THREAT ADAPTED: ${id.replace(/_/g, " ")}`);
    return;
  }
  g.adaptive.learned.push(id);
  say(g, "SHIP", `[TELEMETRY: Unit 07 behavioural shift — ${msg}]`, "alert", "SHIP");
  toast(g, `THREAT ADAPTED: ${id.replace(/_/g, " ")}`);
}

export function updateAdaptiveLearning(g: Game, dt: number) {
  if (!g.config.adaptiveLearning) return;
  const threat = getThreat(g);
  const mut = Math.max(0.5, g.config.mutation);
  // Only build room heat from crew Unit 07 can actually see or still remembers.
  if (threat && !threat.dead) {
    for (const e of g.entities) {
      if (e.faction !== "crew" || e.dead || e.ejected) continue;
      const seen = canSee(g, threat, e, false);
      const mem = !seen ? threat.memory[e.id] : undefined;
      const pos = seen ? e.pos : mem && mem.confidence > 0.25 ? mem.pos : undefined;
      if (!pos) continue;
      const r = roomAt(pos.x, pos.y);
      if (r !== "corridor" && r !== "airlock") {
        const rate = (seen ? 2.6 : 1.0) * (e.id === g.playerId ? 1.35 : 0.65) * mut;
        g.adaptive.roomHeat[r] = Math.min(60, g.adaptive.roomHeat[r] + dt * rate);
        if (g.adaptive.roomHeat[r] > 42 && !g.adaptive.learned.includes("FAVOURED_SHELTER")) {
          g.adaptive.roomHeat[r] = 18;
          unlockAdaptation(g, "FAVOURED_SHELTER", `stalking frequented ${roomName(r)}`);
        }
      }
    }
  }
  // Reset each counter on unlock (or while already active) so the 3-slot window
  // rotates only on genuinely new player/crew tactics instead of thrashing.
  if (g.adaptive.learned.includes("BREACH_DOCTRINE")) {
    g.adaptive.barricadesSmashed = 0;
  } else if (g.adaptive.barricadesSmashed >= 2) {
    g.adaptive.barricadesSmashed = 0;
    unlockAdaptation(g, "BREACH_DOCTRINE", "accelerated hatch-breaching cadence");
  }
  if (g.adaptive.learned.includes("BALLISTIC_WEAVE")) {
    g.adaptive.shotsEndured = 0;
  } else if (g.adaptive.shotsEndured >= 2) {
    g.adaptive.shotsEndured = 0;
    unlockAdaptation(g, "BALLISTIC_WEAVE", "evasive lateral approach under fire");
  }
  if (g.adaptive.learned.includes("SIGNAL_CUTTER")) {
    g.adaptive.radioReports = 0;
  } else if (g.adaptive.radioReports >= 3) {
    g.adaptive.radioReports = 0;
    unlockAdaptation(g, "SIGNAL_CUTTER", "targeting the Bridge comms relay mast");
  }
  if (g.adaptive.learned.includes("LURE_SKEPTIC")) {
    g.adaptive.luresChased = 0;
  } else if (g.adaptive.luresChased >= 2) {
    g.adaptive.luresChased = 0;
    unlockAdaptation(g, "LURE_SKEPTIC", "ignoring thrown scrap lures");
  }
}

function hottestCrewRoom(g: Game): RoomId {
  let best: RoomId = "quarters";
  let bestVal = -1;
  for (const r of ROOMS) {
    if (r.id === "airlock") continue;
    const v = g.adaptive.roomHeat[r.id] ?? 0;
    if (v > bestVal) {
      bestVal = v;
      best = r.id;
    }
  }
  return best;
}

function randomPatrolRoom(g: Game): RoomId {
  const pool = ROOMS.filter((r) => r.id !== "airlock");
  return g.rng.pick(pool).id;
}

// ─── Crew GOAP ───────────────────────────────────────────────────────────────
export function decideCrew(g: Game, e: Entity) {
  const threat = getThreat(g);
  const sees = !!(threat && !threat.dead && canSee(g, e, threat, false));
  if (
    sees &&
    !e.contactSeen &&
    threat &&
    e.id !== g.playerId &&
    g.time - (e.contactReportedAt ?? -Infinity) > 5
  ) {
    reportContact(g, e, threat);
  }
  e.contactSeen = sees;
  const memThreat = threat ? e.memory[threat.id] : undefined;
  // Never use Unit 07's live coordinates when the NPC cannot see her.
  const knownThreatPos = sees
    ? threat?.pos
    : memThreat && g.time - memThreat.t < 12 && memThreat.confidence > 0.12
      ? memThreat.pos
      : undefined;
  const d = knownThreatPos ? dist(e.pos, knownThreatPos) : Infinity;
  const knowsThreatDown = sees
    ? !!(threat?.downed || threat?.restrained)
    : !!(
        memThreat &&
        g.time - memThreat.t < 8 &&
        (memThreat.downed || memThreat.action === "restrain")
      );
  const rung = hesitationRung(e);  const fleeRange = e.traits.includes("cowardly") ? 10.2 : 8.0;
  witnessReactions(g, e, threat);

  if (e.restrained) {
    e.state = "restrain";
    return;
  }
  if (e.unconscious) {
    e.state = "downed";
    return;
  }
  if (e.grabbedBy) {
    e.state = "grab";
    return;
  }  // Carrying someone: keep heading for bed unless Unit 07 is close enough to force a drop
  const carrying = carriedBy(g, e);
  if (carrying) {
    if (sees && threat && d < 6) {
      dropCarry(carrying);
      e.state = "flee";
      e.goal = roomAnchor(safestRoom(g, threat.pos));
      e.goalId = "safe";
      say(g, e.name, `[ALERT: Dropping ${carrying.callsign}! It's too close!]`, "alert", "LOCAL", e.id);
      return;
    }
    const bed = nearestBed(carrying.pos, 99);
    e.state = "rescue";
    e.goal = bed ? { x: bed.x + 0.5, y: bed.y + 0.5 } : roomAnchor("medbay");
    e.goalId = `bed:${carrying.id}`;
    return;
  }
  // Surgeon delivering a corpse to the morgue — don't interrupt the haul.
  if (e.state === "morgue" && e.goalId?.startsWith("morgue:")) {
    const body = g.entities.find((c) => c.id === e.goalId!.replace("morgue:", ""));
    if (body && body.dead && !body.ejected) {
      if (sees && threat && d < 5) {
        body.draggedBy = null;
        e.state = "flee";
        e.goal = roomAnchor(safestRoom(g, threat.pos));
        e.goalId = "safe";
        say(g, e.name, `[ALERT: Leaving ${body.callsign}; Unit 07 is too close!]`, "alert", "LOCAL", e.id);
      }
      return;
    }
  }
  // Keep hiding while Unit 07 is nearby but has not spotted us
  if (e.state === "hide" && threat && !sees && knownThreatPos && d < 9 && !memThreat?.downed) {
    return;
  }

  // DS-B replan rule: stale task claims drop on every re-plan; each adoption
  // below re-registers the live one so two crew never take the same job.
  clearClaims(g, e);

  // Threat-in-sight: 4-rung contextual perception ladder
  if (sees && d < fleeRange && threat && !knowsThreatDown) {
    if (rung === "COMPLY") {
      if (e.state !== "comply" && e.quickChatCd <= 0) {
        say(g, e.name, "[REPORT: Stepping aside. It isn't hurting us.]", "confused", "LOCAL", e.id);
        e.quickChatCd = 9;
      }
      e.state = "comply";
      return;
    }
    if (rung === "HESITATE") {
      if (e.state !== "plead" && e.quickChatCd <= 0) {
        const line =
          e.role === "security"
            ? "[REPORT: Sights on Unit 07 — holding trigger while it stands down.]"
            : "[PLEA: Don't strike — I'm unarmed!]";
        say(g, e.name, line, e.role === "security" ? "confused" : "plea", "LOCAL", e.id);
        e.quickChatCd = 8;
      }
      e.state = "plead";
      return;
    }
    if (e.role === "security" && e.weapon === "pistol" && e.ammo > 0) {
      const confidence = combatScore(g, e, threat);
      if (confidence < 0.6) {
        if (e.state !== "flee" && e.quickChatCd <= 0) {
          say(g, e.name, "[REPORT: Need another set of eyes before I engage.]", "plea", "RADIO", e.id);
          e.quickChatCd = 8;
        }
        e.state = "flee";
        e.goal = roomAnchor(safestRoom(g, threat.pos));
        e.goalId = "safe";
        return;
      }
      if (e.state !== "fight" && e.quickChatCd <= 0) {
        say(g, e.name, "[ALERT: Visual on Unit 07 — engaging!]", "alert", "RADIO", e.id);
        e.quickChatCd = 8;
      }
      e.state = "fight";
      return;
    }
    if ((rung === "PANIC" || rung === "WARY") && d < 4.2 && combatScore(g, e, threat) >= 0.6) {
      e.state = "fight";
      return;
    }
    // Cowards and paranoid crew go to ground out of sight when they can.
    if ((e.traits.includes("cowardly") || e.traits.includes("paranoid")) && (rung === "PANIC" || rung === "WARY")) {
      const cover = findCoverTile(g, e, threat);
      if (cover) {
        if (e.state !== "hide" && e.quickChatCd <= 0) {
          say(g, e.name, "[STATUS: Going to ground. Don't look at it.]", "alert", "LOCAL", e.id);
          e.quickChatCd = 9;
        }
        e.state = "hide";
        e.goal = cover;
        e.goalId = "cover";
        return;
      }
    }
    if (e.state !== "flee" && e.quickChatCd <= 0) {

      say(
        g,
        e.name,
        `[ALERT: Contact in ${roomName(roomAt(threat.pos.x, threat.pos.y))} — falling back!]`,
        "alert",
        "RADIO",
        e.id
      );
      e.quickChatCd = 10;
    }
    e.state = "flee";
    e.goal = roomAnchor(safestRoom(g, threat.pos));
    e.goalId = "safe";
    const door = nearestDoor(g, e, 1.75);
    if (
      door &&
      !g.barricades[barricadeKey(door.x, door.y)] &&
      e.inventory.scrap > 0 &&
      claimTask(g, e, `door:${door.id}`, 30)
    ) {
      e.state = "barricade";
    }
    return;
  }

  // Paranoid crew seal hatches on fresh memory ghosts
  const paraDoor = !sees ? nearestDoor(g, e, 1.7) : undefined;
  if (
    !sees &&
    e.traits.includes("paranoid") &&
    memThreat &&
    memThreat.confidence > 0.5 &&
    e.inventory.scrap > 0 &&
    paraDoor &&
    claimTask(g, e, `door:${paraDoor.id}`, 30)
  ) {
    e.state = "barricade";
    return;
  }

  // Contain incapacitated or restrained Threat
  if (threat && knowsThreatDown && !threat.dead && !e.traits.includes("cowardly")) {
    const knownDownPos = sees ? threat.pos : memThreat?.pos;
    const knownRestrained = sees ? threat.restrained : memThreat?.action === "restrain";
    if (knownDownPos && knownRestrained) {
      const alreadyInLock = isInAirlock(knownDownPos);
      if (
        (!threat.draggedBy || threat.draggedBy === e.id || alreadyInLock) &&
        claimTask(g, e, `rogue:${threat.id}`, 90)
      ) {
        e.state = "eject";
        e.goal = alreadyInLock
          ? { ...AIRLOCK_STAND_POS }
          : threat.draggedBy === e.id
            ? roomAnchor("airlock")
            : { ...knownDownPos };
        e.goalId = "airlock";
        return;
      }
    } else if (knownDownPos && e.inventory.ties > 0 && claimTask(g, e, `rogue:${threat.id}`, 90)) {
      e.state = "restrain";
      e.goal = { ...knownDownPos };
      e.goalId = threat.id;
      return;
    }
  }

  // Self-triage
  if (e.bleed > 28 || e.hp < 48) {
    e.state = "heal";
    e.goal = roomAnchor("medbay");
    e.goalId = "medbay";
    return;
  }

  // A visibly armed colleague with repeated friendly-fire incidents is an
  // immediate hazard, not a reason to chase unrelated sounds or do chores.
  const hazard = g.entities.find((other) => isHazard(g, e, other));
  if (hazard) {
    e.state = "flee";
    e.goal = roomAnchor(safestRoom(g, hazard.pos));
    e.goalId = "avoid-armed";
    if (e.quickChatCd <= 0) {
      say(g, e.name, `[PLEA: ${hazard.callsign}, point that thing away from us!]`, "plea", "LOCAL", e.id);
      e.quickChatCd = 9;
    }
    return;
  }
  // The surgeon stabilises before transport; others can carry a casualty to bed.
  const rescue = rescueCandidate(g, e, threat);
  if (rescue && e.role === "surgeon" && e.inventory.bandages > 0 && claimTask(g, e, `aid:${rescue.entity.id}`, 60)) {
    e.state = "aid";
    e.goal = { ...rescue.pos };
    e.goalId = rescue.entity.id;
    return;
  }
  if (rescue && claimTask(g, e, `aid:${rescue.entity.id}`, 60)) {
    e.state = "rescue";
    e.goal = { ...rescue.pos };
    e.goalId = rescue.entity.id;
    return;
  }

  // Cowardly workers still dress a nearby visible ally once danger has passed.
  const downedCrew = g.entities.find(
    (c) =>
      c.faction === "crew" &&
      c.id !== e.id &&
      !c.dead &&
      (c.downed || c.unconscious) &&
      dist(e.pos, c.pos) < 8 &&
      canSee(g, e, c, true)
  );
  if (
    downedCrew &&
    e.inventory.bandages > 0 &&
    !sees &&
    claimTask(g, e, `aid:${downedCrew.id}`, 60)
  ) {
    e.state = "aid";
    e.goal = { ...downedCrew.pos };
    e.goalId = downedCrew.id;
    return;
  }

  // Ship-first maintenance duties
  const scrubberProp = PROPS.find((p) => p.id === "scrubber");
  if (
    (e.role === "engineer" || g.ship.o2Level < 42) &&
    g.ship.scrubber.hp < 85 &&
    scrubberProp &&
    claimTask(g, e, "node:scrubber", 60)
  ) {
    e.state = "work";
    e.goal = { x: scrubberProp.x + 0.5, y: scrubberProp.y + 0.5 };
    e.goalId = "scrubber";
    return;
  }
  const relayMast = PROPS.find((p) => p.kind === "relay");
  if (e.role === "engineer" && g.ship.comms.hp < 60 && relayMast && claimTask(g, e, "node:comms", 60)) {
    e.state = "work";
    e.goal = { x: relayMast.x + 0.5, y: relayMast.y + 0.5 };
    e.goalId = "comms";
    return;
  }
  const broken = g.ship.conduits.find((c) => c.hp < 92);
  if (e.role === "engineer" && broken && claimTask(g, e, `node:${broken.id}`, 60)) {
    e.state = "work";
    e.goal = { x: broken.x + 0.5, y: broken.y + 0.5 };
    e.goalId = broken.id;
    return;
  }
  if (e.role === "engineer" && g.ship.reactor.hp < 88) {
    const rx = PROPS.find((p) => p.id === "reactor-1");
    if (rx && claimTask(g, e, "node:reactor", 60)) {
      e.state = "work";
      e.goal = { x: rx.x + 0.5, y: rx.y + 0.5 };
      e.goalId = "reactor";
      return;
    }
  }

  // Scavenge: restock from a nearby container (DS `loot_container` channel).
  // Protected key/cyber/suit gear and weapon-lockers are off-limits (see takeContainerLoot).
  if (!sees) {
    const stash = scavengeCandidate(g, e);
    if (stash && claimTask(g, e, `scav:${stash.id}`, 25)) {
      e.state = "scavenge";
      e.goal = { x: stash.x + 0.5, y: stash.y + 0.5 };
      e.goalId = `loot:${stash.id}`;
      if (e.quickChatCd <= 0 && g.rng.chance(0.4)) {
        say(g, e.name, `[STATUS: Checking ${stash.label} for supplies.]`, "status", "LOCAL", e.id);
        e.quickChatCd = 9;
      }
      return;
    }
  }

  // Acoustic reports become a time-bounded investigation goal. No live source
  // position is consulted after the sound has been heard.
  const activeSignal = e.heardSignals.find((s) => s.id === e.investigateSignalId);
  if (!sees && e.state === "investigate" && activeSignal && g.time - activeSignal.t < 12) {
    e.goal = { ...activeSignal.pos };
    e.goalId = `sound:${activeSignal.id}`;
    return;
  }
  if (e.investigateSignalId !== null && !activeSignal) e.investigateSignalId = null;

  const pendingSignal = !sees ? selectSignal(g, e) : undefined;
  if (pendingSignal) {
    pendingSignal.handled = true;
    e.investigateSignalId = pendingSignal.id;
    e.goal = { ...pendingSignal.pos };
    e.goalId = `sound:${pendingSignal.id}`;
    const hostileReport = isHostileReport(pendingSignal);
    if (hostileReport) {
      e.hostileScore = clamp(e.hostileScore + 0.1 * pendingSignal.strength, 0, 2.2);
      e.stress = clamp(e.stress + 4 * pendingSignal.strength, 0, 100);
    }
    if (hostileReport && e.traits.includes("cowardly")) {
      e.state = "flee";
      e.goal = roomAnchor(safestRoom(g, pendingSignal.pos));
      e.goalId = "safe";
    } else {
      e.state = "investigate";
    }
    if (e.quickChatCd <= 0) {
      const sector = roomName(roomAt(pendingSignal.pos.x, pendingSignal.pos.y));
      const text = hostileReport
        ? `[ALERT: Heard ${pendingSignal.label} in ${sector} — moving to verify.]`
        : `[STATUS: Heard ${pendingSignal.label} in ${sector} — checking.]`;
      say(g, e.name, text, hostileReport ? "alert" : "status", "RADIO", e.id);
      e.quickChatCd = 7;
    }
    relaySignal(g, e, pendingSignal);
    return;
  }

  // Loyal crew and the surgeon go looking for a colleague who just dropped out of sight
  const lead = missingAllyLead(g, e);
  if (lead) {
    e.state = "search";
    e.goal = { ...lead.pos };
    e.goalId = `search:${lead.id}`;
    return;
  }

  // R3 surgeon: harvest an implant from a found corpse, then store the body.
  // Only fires when the surgeon isn't already mid-harvest/morgue/containment.
  const isSurgeon = e.role === "surgeon" || e.traits.includes("surgeon");
  if (isSurgeon && e.state !== "harvest" && e.state !== "morgue") {
    const corpse = salvageCorpse(g, e);
    if (corpse && dist(e.pos, corpse.pos) < 14 && claimTask(g, e, `scav:${corpse.id}`, 60)) {
      e.state = "harvest";
      e.goal = { ...corpse.pos };
      e.goalId = corpse.id;
      return;
    }
  }

  // R1 crew autonomy: arm the shuttle and hold the Bridge when the shift is won
  if (SHUTTLE_CREW.has(e.role) || e.traits.some((t) => SHUTTLE_CREW.has(t))) {
    if (!g.ship.shuttleReady && shouldAbandon(g) && !sees) {
      e.state = "arm";
      e.goal = bridgeConsole();
      e.goalId = "shuttle-console";
      if (e.quickChatCd <= 0) {
        say(g, e.name, "[ORDER: Getting us out of here. Bridge, now.]", "order", "RADIO", e.id);
        e.quickChatCd = 9;
      }
      return;
    }
    if (g.ship.shuttleReady && !sees) {
      e.state = "hold";
      e.goal = roomAnchor("bridge");
      e.goalId = "hold-bridge";
      return;
    }
  }

  // Keep player-issued rally goal if active
if (e.goalId === "rally" && e.goal) {
    e.state = "patrol";
    return;
  }  // Loyal crew keep close to a living ally instead of wandering off alone
  const buddy = e.traits.includes("loyal")
    ? nearestEntity(g, e, 12, (c) => c.faction === "crew" && !c.downed && !c.unconscious && !c.restrained && !c.carried && !c.grabbedBy)
    : undefined;
  if (buddy && dist(e.pos, buddy.pos) > 3.2) {
    e.state = "patrol";
    e.goal = { ...buddy.pos };
    e.goalId = `buddy:${buddy.id}`;
    return;
  }
  // M3.0 rotating duty schedule: WATCH (role station), MESS (table), REST (bunk).
  const quartersUnsafe = !!knownThreatPos && roomAt(knownThreatPos.x, knownThreatPos.y) === "quarters";
  const phase = dutyPhaseOf(e, g.time);
  if (phase === "rest" && !quartersUnsafe) {
    const bunk = dutyBunkPos(e);
    e.state = "rest";
    e.goalId = "duty:rest";
    e.goal = dist(e.pos, bunk) < 0.85 ? null : bunk;
    return;
  }
  if (phase === "mess" && !quartersUnsafe) {
    const seat = dutyMessSeat(e);
    e.state = "mess";
    e.goalId = "duty:mess";
    e.goal = dist(e.pos, seat) < 0.85 ? null : seat;
    return;
  }

  e.state = "patrol";
  if (!e.goal || e.goalId === "duty:rest" || e.goalId === "duty:mess") {
    e.goal = roomAnchor(dutyStationRoom(g, e));
    e.goalId = "patrol";
  }
}

export function actCrew(g: Game, e: Entity, dt: number) {
  const threat = getThreat(g);
  const workRate = e.role === "engineer" || e.traits.includes("engineer") ? 1.75 : 1;

  if (e.traits.includes("clumsy") && e.stress > 55 && g.rng.chance(dt * 0.038)) {
    emitSound(g, e.pos, e, 5.5, "CLATTER");
    floatText(g, e.pos, "FUMBLE", "#d6b46a");
  }

  switch (e.state) {
    case "comply": {
      if (threat) {
        e.facing = Math.atan2(threat.pos.y - e.pos.y, threat.pos.x - e.pos.x);
        e.gesture = 0.6;
        const d = dist(e.pos, threat.pos);
        if (d < 2.6) {
          const awayX = (e.pos.x - threat.pos.x) / Math.max(0.2, d);
          const awayY = (e.pos.y - threat.pos.y) / Math.max(0.2, d);
          moveEntity(g, e, awayX - awayY * 0.55, awayY + awayX * 0.55, dt, false, 0.72);
        }
      }
      e.stress = Math.max(0, e.stress - 4.5 * dt);
      break;
    }
    case "flee": {
      if (!e.goal) {
        const known = threat && canSee(g, e, threat, false)
          ? threat.pos
          : threat && e.memory[threat.id] && g.time - e.memory[threat.id].t < 12
            ? e.memory[threat.id].pos
            : e.heardSignals.find((s) => s.sourceFaction === "threat" && g.time - s.t < 8)?.pos;
        e.goal = roomAnchor(safestRoom(g, known ?? e.pos));
      }
      const wary = hesitationRung(e) === "WARY";
      const arrived = followGoal(g, e, dt, wary ? 0.92 : 1.18);
      if (wary && threat && canSee(g, e, threat, false)) {
        e.facing = Math.atan2(threat.pos.y - e.pos.y, threat.pos.x - e.pos.x);
      }
      if (arrived) {
        e.goal = null;
        e.stress = Math.max(0, e.stress - 8);
        if (e.quickChatCd <= 0) {
          say(
            g,
            e.name,
            `[STATUS: Sheltering in ${roomName(roomAt(e.pos.x, e.pos.y))}.]`,
            "status",
            "LOCAL",
            e.id
          );
          e.quickChatCd = 11;
        }
      }
      break;
    }
    case "barricade": {
      const door = nearestDoor(g, e, 1.9);
      if (
        !door ||
        g.barricades[barricadeKey(door.x, door.y)] ||
        e.inventory.scrap <= 0 ||
        !claimTask(g, e, `door:${door.id}`, 30)
      ) {
        e.state = "flee";
        e.goal = null;
        e.workT = 0;
        break;
      }
      e.facing = Math.atan2(door.y + 0.5 - e.pos.y, door.x + 0.5 - e.pos.x);
      e.workT += dt * workRate;
      if (e.workT > 2.0) {
        e.workT = 0;
        if (placeBarricade(g, e, door)) {
          say(g, e.name, `[ORDER: ${door.label} barricaded!]`, "order", "LOCAL", e.id);
        }
        e.state = "flee";
        e.goal = null;
      }
      break;
    }
    case "plead": {
      if (threat) e.facing = Math.atan2(threat.pos.y - e.pos.y, threat.pos.x - e.pos.x);
      e.gesture = 0.5;
      if (e.role === "security" && e.weapon === "pistol") {
        e.focus = Math.min(0.85, e.focus + dt * 0.42);
      }
      break;
    }
    case "fight": {
      if (!threat || threat.dead) {
        e.state = "patrol";
        e.goal = null;
        break;
      }
      if (threat.downed || threat.restrained) {
        e.state = "patrol";
        e.goal = null;
        break;
      }
      if (!canSee(g, e, threat, false)) {
        // A security officer cannot track or fire through a bulkhead.
        const last = e.memory[threat.id];
        e.state = "flee";
        e.goal = roomAnchor(safestRoom(g, last?.pos ?? e.pos));
        e.goalId = "safe";
        e.focus = 0;
        break;
      }
      e.facing = Math.atan2(threat.pos.y - e.pos.y, threat.pos.x - e.pos.x);
      const d = dist(e.pos, threat.pos);
      if (e.weapon === "pistol" && e.ammo > 0) {
        if (d > 6.5) {
          e.goal = { ...threat.pos };
          e.goalId = threat.id;
          followGoal(g, e, dt, 0.92);
        } else {
          e.focus = Math.min(1, e.focus + dt / focusTime(g, e));
          if (e.attackCd <= 0 && e.focus > 0.34) {
            e.attackCd = 1.45;
            const acc = clamp(0.24 + e.focus * 0.52 - e.stress * 0.0022, 0.1, 0.78);
            e.focus = 0.1;
            fireSidearm(g, e, threat, acc, 22, 36);
          }
        }
      } else {
        if (e.weapon === "pistol" && e.ammo <= 0) {
          e.weapon = e.secondaryWeapon !== "none" ? e.secondaryWeapon : "wrench";
          say(g, e.name, "[ALERT: Sidearm dry — switching to wrench!]", "alert", "LOCAL", e.id);
        }
        if (d < 1.8 && e.attackCd <= 0) {
          e.swingMax = 0.3;
          e.swingT = 0.3;
          e.swingPending = true;
          e.attackCd = 1;
          e.stamina = Math.max(0, e.stamina - 14);
          pushSfx(g, "swing", e.pos, 0.65);
        } else if (d >= 1.8) {
          e.goal = { ...threat.pos };
          followGoal(g, e, dt, 0.95);
        }
      }
      break;
    }
    case "heal": {
      const arrived = followGoal(g, e, dt, 1);
      if (arrived || dist(e.pos, roomAnchor("medbay")) < 2.6 || e.bleed > 55) {
        if (e.inventory.bandages > 0) {
          e.inventory.bandages--;
          e.bleed = 0;
          e.hp = Math.min(e.maxHp, e.hp + (e.traits.includes("surgeon") ? 26 : 14));
          e.bandaged = true;
          say(g, e.name, "[STATUS: Bleeding staunched.]", "status", "LOCAL", e.id);
        }
        e.goal = null;
        e.state = "patrol";
      }
      break;
    }
    case "work": {
      if (!e.goal) {
        e.state = "patrol";
        break;
      }
      const arrived = followGoal(g, e, dt, 1);
      if (arrived || dist(e.pos, e.goal) < 1.65) {
        e.workT += dt * workRate;
        if (e.workT > 3.6) {
          e.workT = 0;
          if (e.goalId === "scrubber") {
            g.ship.scrubber.hp = 100;
            say(g, e.name, "[STATUS: O₂ scrubbers online in Engineering.]", "status", "RADIO", e.id);
          } else if (e.goalId === "reactor") {
            g.ship.reactor.hp = 100;
            g.ship.reactor.output = 100;
            say(g, e.name, "[STATUS: Reactor output stabilised at 100%.]", "status", "RADIO", e.id);
          } else if (e.goalId === "comms") {
            g.ship.comms.hp = 100;
            say(g, e.name, "[STATUS: Comms relay mast repaired. Radio net back at full range.]", "status", "RADIO", e.id);
          } else {
            const c = g.ship.conduits.find((cc) => cc.id === e.goalId);
            if (c) {
              c.hp = 100;
              say(
                g,
                e.name,
                `[STATUS: ${roomName(roomAt(c.x, c.y))} conduit restored.]`,
                "status",
                "RADIO",
                e.id
              );
            }
          }
          g.stats.repairs++;
          pushSfx(g, "repair", e.pos, 0.7);
          e.goal = null;
        }
      }
      break;
    }
    case "scavenge": {
      const prop = PROPS.find((pp) => `loot:${pp.id}` === e.goalId);
      const spot = prop ? { x: prop.x + 0.5, y: prop.y + 0.5 } : null;
      if (!prop || !spot || g.looted[prop.id]) {
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        e.workT = 0;
        break;
      }
      const arrived = dist(e.pos, spot) < 1.7 || followGoal(g, e, dt, 1);
      if (arrived) {
        e.facing = Math.atan2(spot.y - e.pos.y, spot.x - e.pos.x);
        e.workT += dt * workRate;
        if (e.workT > 1.8) {
          e.workT = 0;
          takeContainerLoot(g, e, prop);
          e.state = "patrol";
          e.goal = null;
          e.goalId = null;
        }
      }
      break;
    }
    case "harvest": {
      const corpse = g.entities.find((c) => c.id === e.goalId);
      if (!corpse || !corpse.dead || corpse.ejected || (corpse.cyber.length === 0 && corpse.looseCyber.length === 0)) {
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      e.goal = { ...corpse.pos };
      const arrived = followGoal(g, e, dt, 1.05);
      if (arrived || dist(e.pos, corpse.pos) < 1.5) {
        const implant = corpse.cyber.shift() ?? corpse.looseCyber.shift();
        if (implant) {
          e.looseCyber.push(implant);
          if (e.role !== "surgeon" && !e.traits.includes("surgeon")) {
            e.bleed = clamp(e.bleed + 8, 0, 100);
            e.stress = clamp(e.stress + 8, 0, 100);
          }
          pushSfx(g, "surgery", corpse.pos, 0.7);
          say(
            g,
            e.name,
            `[STATUS: Took the ${CYBERWARE[implant].short} off ${corpse.callsign}.]`,
            "status",
            "RADIO",
            e.id
          );
        }
        e.state = "morgue";
        e.goal = morgueDrawer();
        e.goalId = `morgue:${corpse.id}`;
        corpse.draggedBy = e.id;
      }
      break;
    }
    case "morgue": {
      const body = g.entities.find((c) => c.id === (e.goalId ?? "").replace("morgue:", ""));
      if (!body || !body.dead) {
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      if (body.draggedBy !== e.id) body.draggedBy = e.id;
      e.goal = morgueDrawer();
      const reached = followGoal(g, e, dt, 0.9) || dist(e.pos, morgueDrawer()) < 1.6;
      if (reached) {
        const stored = storeInMorgue(g, e, body);
        if (!stored) {
          body.draggedBy = null;
          say(g, e.name, "[STATUS: No drawer space left. Leaving the body here.]", "status", "LOCAL", e.id);
        }
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
      }
      break;
    }
    case "arm": {
      const arrived = followGoal(g, e, dt, 1.1);
      if (arrived || dist(e.pos, bridgeConsole()) < 2.2) {
        if (!g.ship.shuttleReady) {
          g.ship.shuttleReady = true;
          pushSfx(g, "alarm", e.pos, 0.7);
          say(g, e.name, "[ORDER: Shuttle armed. Everyone to the Bridge!]", "order", "RADIO", e.id);
          toast(g, "CREW ARMED THE SHUTTLE");
        }
        e.state = "hold";
        e.goal = roomAnchor("bridge");
        e.goalId = "hold-bridge";
      }
      break;
    }
    case "hold": {
      const threatNow = getThreat(g);
      if (threatNow && !threatNow.dead && canSee(g, e, threatNow, false) && dist(e.pos, threatNow.pos) < 7) {
        e.state = "flee";
        e.goal = roomAnchor(safestRoom(g, threatNow.pos));
        e.goalId = "safe";
        break;
      }
      e.facing = Math.atan2(
        roomAnchor("bridge").y - e.pos.y,
        roomAnchor("bridge").x - e.pos.x
      );
      followGoal(g, e, dt, 0.9);
      break;
    }
    case "investigate": {
      const signal = e.heardSignals.find((s) => s.id === e.investigateSignalId);
      if (!signal || g.time - signal.t >= 12) {
        if (signal) signal.handled = true;
        e.investigateSignalId = null;
        e.goal = null;
        e.goalId = null;
        e.state = "patrol";
        break;
      }
      const source = signal.sourceId && g.entities.find((actor) => actor.id === signal.sourceId);
      if (source && !source.dead && canSee(g, e, source, false)) {
        signal.handled = true;
        e.investigateSignalId = null;
        e.goal = null;
        e.goalId = null;
        decideCrew(g, e);
        break;
      }
      e.goal = { ...signal.pos };
      const arrived = followGoal(g, e, dt, 0.78);
      if (arrived || dist(e.pos, signal.pos) < 1.0) {
        signal.handled = true;
        e.investigateSignalId = null;
        e.goal = null;
        e.goalId = null;
        e.state = "patrol";
        if (e.quickChatCd <= 0) {
          say(g, e.name, "[STATUS: Reached the noise. No visual contact.]", "status", "RADIO", e.id);
          e.quickChatCd = 8;
        }
      }
      break;
    }
    case "hide": {
      const threatNow = threat;
      if (threatNow && !threatNow.dead && canSee(g, threatNow, e, false)) {
        e.state = "flee";
        e.goal = null;
        e.goalId = "safe";
        break;
      }
      const arrived = followGoal(g, e, dt, 0.9);
      const known = threatNow && canSee(g, e, threatNow, false)
        ? threatNow.pos
        : threatNow && e.memory[threatNow.id] && g.time - e.memory[threatNow.id].t < 12
          ? e.memory[threatNow.id].pos
          : undefined;
      if (arrived && known) e.facing = Math.atan2(known.y - e.pos.y, known.x - e.pos.x);
      e.stress = clamp(e.stress + 1.2 * dt, 0, 100);
      // Unit 07 walking past a hidden worker without seeing them is a non-hostile act
      if (threatNow && !threatNow.dead && known && dist(e.pos, known) < 3.6 && !canSee(g, threatNow, e, false) && e.passCreditCd <= 0) {
        e.passCreditCd = 10;
        registerNonHostile(g, threatNow, 0.18, "walked past a hiding worker without looking");
      }
      break;
    }
    case "rescue": {
      const carried = carriedBy(g, e);
      if (carried) {
        const bed = nearestBed(e.pos, 2.6);
        const bedGoal = bed ? { x: bed.x + 0.5, y: bed.y + 0.5 } : null;
        const arrived = e.goal ? followGoal(g, e, dt, 0.9) : true;
        if (arrived || (bedGoal && dist(e.pos, bedGoal) < 1.5)) {
          carried.carried = false;
          tuckIn(g, e, carried, bed);
          say(g, e.name, `[STATUS: ${carried.callsign} is in bed. Stay down, you hear?]`, "status", "LOCAL", e.id);
          e.state = "patrol";
          e.goal = null;
          e.goalId = null;
        }
        break;
      }
      const v = g.entities.find((c) => c.id === e.goalId);
      const lead = v && casualtyLead(g, e, v);
      if (!v || !lead) {
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      e.goal = { ...lead.pos };
      const arrived = followGoal(g, e, dt, 1.05);
      if (lead.visible && dist(e.pos, v.pos) < 1.2) {
        startCarryNPC(g, e, v);
      } else if (!lead.visible && arrived) {
        // A remembered casualty was moved: search the old spot, not their new one.
        delete e.memory[v.id];
        e.searchAt = g.time + 10;
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        if (e.quickChatCd <= 0) {
          say(g, e.name, `[STATUS: ${v.callsign} isn't where I last saw them.]`, "confused", "LOCAL", e.id);
          e.quickChatCd = 7;
        }
      }
      break;
    }
    case "search": {
      const arrived = followGoal(g, e, dt, 0.95);
      if (arrived) {
        const id = (e.goalId ?? "").replace("search:", "");
        const lost = g.entities.find((c) => c.id === id);
        say(g, e.name, `[STATUS: Nobody here. Where did ${lost ? lost.callsign : "they"} go?]`, "confused", "LOCAL", e.id);
        e.searchAt = g.time + 35;
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
      }
      break;
    }
    case "aid": {
      const target = g.entities.find((c) => c.id === e.goalId);
      const lead = target && casualtyLead(g, e, target);
      if (!target || !lead) {
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      e.goal = { ...lead.pos };
      const arrived = followGoal(g, e, dt, 1.12);
      if (!lead.visible && arrived) {
        delete e.memory[target.id];
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      if (lead.visible && (arrived || dist(e.pos, target.pos) < 1.6)) {
        if (e.inventory.bandages > 0) {
          e.inventory.bandages--;
          target.bleed = 0;
          target.hp = Math.min(
            target.maxHp,
            Math.max(22, target.hp + (e.traits.includes("surgeon") ? 30 : 18))
          );
          target.downed = false;
          target.bandaged = true;
          target.state = "idle";
          say(g, e.name, `[STATUS: ${target.callsign} stabilised and up.]`, "status", "RADIO", e.id);
        }
        e.state = "patrol";
        e.goal = null;
      }
      break;
    }
    case "restrain": {
      if (!threat || threat.ejected) {
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      const visible = canSee(g, e, threat, true);
      const last = e.memory[threat.id];
      const known = visible
        ? threat.pos
        : last && last.downed && g.time - last.t < 8
          ? last.pos
          : undefined;
      if (!known || (visible && (threat.dead || (!threat.downed && !threat.restrained)))) {
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      e.goal = { ...known };
      const arrived = followGoal(g, e, dt, 1.1);
      if (!visible && arrived) {
        delete e.memory[threat.id];
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      if (visible && (arrived || dist(e.pos, threat.pos) < 1.65)) {
        if (!threat.restrained && e.inventory.ties > 0) {
          e.workT += dt;
          if (e.workT > 2) {
            e.workT = 0;
            threat.restrained = true;
            e.inventory.ties--;
            say(g, e.name, "[ORDER: Unit 07 zip-tied! Hauling to Airlock!]", "order", "RADIO", e.id);
            e.state = "eject";
            e.goal = roomAnchor("airlock");
            threat.draggedBy = e.id;
          }
        } else if (threat.restrained) {
          e.state = "eject";
          e.goal = roomAnchor("airlock");
          if (!threat.draggedBy) threat.draggedBy = e.id;
        }
      }
      break;
    }
    case "eject": {
      if (!threat || threat.dead) {
        e.state = "patrol";
        e.goal = null;
        break;
      }
      const carrying = threat.draggedBy === e.id;
      if (threat.draggedBy && !carrying) {
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      const visible = canSee(g, e, threat, true);
      if (!carrying && !visible) {
        const last = e.memory[threat.id];
        const known = last && last.downed && g.time - last.t < 8 ? last.pos : undefined;
        if (!known) {
          e.state = "patrol";
          e.goal = null;
          e.goalId = null;
          break;
        }
        e.goal = { ...known };
        const arrived = followGoal(g, e, dt, 1);
        if (arrived) {
          delete e.memory[threat.id];
          e.state = "patrol";
          e.goal = null;
          e.goalId = null;
        }
        break;
      }
      if (isInAirlock(threat.pos)) {
        if (threat.draggedBy === e.id) threat.draggedBy = null;
        e.goal = { ...AIRLOCK_STAND_POS };
        followGoal(g, e, dt, 1.08);
        if (dist(e.pos, AIRLOCK_PANEL_POS) < 2.1 && !isInAirlock(e.pos)) {
          startAirlockCycle(g, e, threat);
          e.state = "flee";
          e.goal = roomAnchor("quarters");
        }
        break;
      }
      if (!threat.draggedBy && dist(e.pos, threat.pos) < 1.8) {
        threat.draggedBy = e.id;
      }
      e.goal = threat.draggedBy === e.id ? roomAnchor("airlock") : { ...threat.pos };
      followGoal(g, e, dt, 1);
      break;
    }
    case "rest": {
      const bunk = dutyBunkPos(e);
      if (dist(e.pos, bunk) >= 0.85) {
        e.goal = bunk;
        followGoal(g, e, dt, 0.82);
      } else {
        e.goal = null;
        e.fatigue = Math.max(0, e.fatigue - 6 * dt);
        e.stress = Math.max(0, e.stress - 3 * dt);
        e.syncDrift = Math.max(0, e.syncDrift - 0.4 * dt);
        if (e.bleed <= 0 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + 0.5 * dt);
      }
      break;
    }
    case "mess": {
      const seat = dutyMessSeat(e);
      if (dist(e.pos, seat) >= 0.85) {
        e.goal = seat;
        followGoal(g, e, dt, 0.85);
      } else {
        e.goal = null;
        e.facing = Math.atan2(17.5 - e.pos.y, 25.5 - e.pos.x);
        e.stress = Math.max(0, e.stress - 2.5 * dt);
        e.fatigue = Math.max(0, e.fatigue - 1.5 * dt);
        if (e.quickChatCd <= 0 && g.rng.chance(dt * 0.06)) {
          const lines = [
            "[STATUS: Ration paste is cold again. Better than nothing.]",
            "[STATUS: Taking five at the mess table before next watch.]",
            "[STATUS: Anyone else hear the hull settling?]",
          ];
          say(g, e.name, g.rng.pick(lines), "status", "LOCAL", e.id);
          e.quickChatCd = 22;
        }
      }
      break;
    }
    default: {
      const arrived = followGoal(g, e, dt, 0.85);
      if (arrived || !e.goal) {
        if (e.quickChatCd <= 0 && g.rng.chance(0.2)) {
          const line =
            traitBark(g, e) ?? `[STATUS: Sector quiet in ${roomName(roomAt(e.pos.x, e.pos.y))}.]`;
          say(g, e.name, line, "status", "LOCAL", e.id);
          e.quickChatCd = 16;
        }
        e.goal = roomAnchor(dutyStationRoom(g, e));
        e.goalId = "patrol";
      }
      break;
    }
  }

}

// ─── Threat AI (Unit 07) ─────────────────────────────────────────────────────
export function decideThreat(g: Game, e: Entity) {
  if (e.state === "eject" && e.goalId) {
    const victim = g.entities.find((x) => x.id === e.goalId);
    if (victim && !victim.ejected && isInAirlock(victim.pos) && g.ejectT <= 0) {
      return;
    }
  }
  const dragging = g.entities.find((x) => x.draggedBy === e.id);
  if (dragging) {
    e.state = "drag";
    // Below high aggression she carries the unconscious to a bunk instead of the airlock.
    const bed =
      g.config.aggression < 1.25 && dragging.faction === "crew" && !dragging.dead
        ? nearestBed(e.pos, 99)
        : undefined;
    if (bed) {
      e.goal = { x: bed.x + 0.5, y: bed.y + 0.5 };
      e.goalId = "tuck";
    } else {
      e.goal = roomAnchor("airlock");
      e.goalId = "airlock";
    }
    return;
  }
  const grabbed = g.entities.find((x) => x.grabbedBy === e.id);
  if (grabbed) {
    e.state = "choke";
    return;
  }  // Mourning: Unit 07 stops beside a fallen crewmate and stays with them a moment
  if (!e.mourned) e.mourned = [];
  const fallen = g.entities.find(
    (c) =>
      c.faction === "crew" &&
      c.dead &&
      !c.ejected &&
      !e.mourned!.includes(c.id) &&
      dist(c.pos, e.pos) < 5 &&
      canSee(g, e, c, true)
  );
  if (fallen) {
    e.mourned.push(fallen.id);
    e.calmUntil = g.time + 3;
    e.gesture = 3;
    say(g, e.name, `[PLEA: Shh… I'm sorry, ${fallen.callsign}. You weren't supposed to be alone.]`, "plea", "LOCAL", e.id);
    registerNonHostile(g, e, 0.2, "mourned a fallen worker beside the body");
  }
  if (e.calmUntil && g.time < e.calmUntil && g.config.aggression < 1.6) {
    e.state = "idle";
    return;
  }

  // Escort: a crewmate is being carried to bed — Unit 07 walks a few paces behind
  const ward = g.entities.find((v) => v.faction === "crew" && v.carried && !v.dead && v.draggedBy);
  const carrier = ward ? g.entities.find((c) => c.id === ward.draggedBy) : undefined;
  if (carrier && !carrier.dead && g.config.aggression < 1.6 && canSee(g, e, carrier, false) && dist(e.pos, carrier.pos) < 12) {
    e.state = "escort";
    e.goal = null;
    e.goalId = carrier.id;
    return;
  }

  // Tactical withdrawal when badly damaged (Alien: Isolation pacing)
  if (e.hp < 50 && e.retreatCd <= 0) {
    e.state = "retreat";
    e.goal = roomAnchor(safestRoom(g, e.pos));
    e.goalId = "retreat";
    e.retreatCd = 28;
    say(g, "SHIP", "[TELEMETRY: Unit 07 withdrawing into deep hull.]", "status", "SHIP");
    return;
  }
  if (e.state === "retreat" && e.goal) return;

  const crew = g.entities.filter(
    (c) => c.faction === "crew" && !c.ejected
  );
  const visible = crew
    .filter((c) => !c.dead && !c.downed && !c.unconscious && canSee(g, e, c, false))
    .sort((a, b) => dist(a.pos, e.pos) - dist(b.pos, e.pos))[0];
  // Stale target selection uses only the last-seen coordinates, never live hidden positions.
  const known = crew
    .map((c) => ({ entity: c, memory: e.memory[c.id] }))
    .filter(
      (item) =>
        !!item.memory &&
        !item.memory.dead &&
        !item.memory.downed &&
        item.memory.confidence > 0.25 &&
        g.time - item.memory.t < 14
    )
    .sort((a, b) => dist(a.memory!.pos, e.pos) - dist(b.memory!.pos, e.pos))[0];
  const target = visible ?? known?.entity;
  const targetPos = visible?.pos ?? known?.memory?.pos;

  // Low-aggression curiosity pause when crew clearly stands down
  if (
    visible &&
    g.config.aggression <= 0.65 &&
    (visible.gesture > 0 || visible.state === "plead" || visible.state === "comply") &&
    dist(e.pos, visible.pos) > 2.2
  ) {
    e.state = "idle";
    e.facing = Math.atan2(visible.pos.y - e.pos.y, visible.pos.x - e.pos.x);
    e.gesture = 1.0;
    return;
  }

  if (target && targetPos) {
    // Fresh visual contact supersedes any ongoing sweep of an older sighting.
    if (visible) {
      e.sweepUntil = undefined;
      e.sweepPoints = undefined;
      e.sweepIndex = 0;
    }
    const d = dist(e.pos, targetPos);
    if (d < 1.85 && e.attackCd <= 0 && visible) {
      if (g.rng.chance(0.62)) {
        e.state = "grab";
      } else {
        e.state = "hunt";
        e.facing = Math.atan2(visible.pos.y - e.pos.y, visible.pos.x - e.pos.x);
        e.swingMax = 0.28;
        e.swingT = 0.28;
        e.swingPending = true;
        e.attackCd = 1.15;
        pushSfx(g, "swing", e.pos, 0.85);
      }
    } else {
      e.state = "hunt";
      e.goal = { ...targetPos };
      e.goalId = target.id;
    }
    return;
  }

  // Keep approaching the *heard* position until it is checked or expires.
  // The signal is handled on pickup, so it must be followed by ID thereafter.
  const activeSound = e.heardSignals.find((s) => s.id === e.investigateSignalId);
  if (activeSound && g.time - activeSound.t < 12 && dist(e.pos, activeSound.pos) >= 0.85) {
    e.state = "hunt";
    e.goal = { ...activeSound.pos };
    e.goalId = `sound:${activeSound.id}`;
    return;
  }
  if (e.investigateSignalId !== null) {
    e.investigateSignalId = null;
    e.goal = null;
    e.goalId = null;
  }

  // Investigate a sound source snapshot when there is no visual or fresh ghost.
  const signal = selectSignal(g, e);
  if (signal) {
    signal.handled = true;
    if (
      signal.label === "SCRAP LURE" &&
      g.config.adaptiveLearning &&
      !g.adaptive.learned.includes("LURE_SKEPTIC")
    ) {
      g.adaptive.luresChased++;
    }
    e.investigateSignalId = signal.id;
    e.state = "hunt";
    e.goal = { ...signal.pos };
    e.goalId = `sound:${signal.id}`;
    return;
  }

  // A sighting remains an investigation clue after seeing its old tile empty.
  // Sweep each confirmed sighting at most once, for at most nine seconds.
  const lastMemory = crew
    .map((c) => e.memory[c.id])
    .filter((memory) => memory && !memory.dead && !memory.downed)
    .sort((a, b) => b.t - a.t)[0];
  const origin =
    e.sweepOrigin && (!lastMemory || e.sweepOrigin.t >= lastMemory.t)
      ? e.sweepOrigin
      : lastMemory;

  if (e.sweepUntil && e.sweepPoints) {
    if (g.time < e.sweepUntil) {
      let index = e.sweepIndex ?? 0;
      while (index < e.sweepPoints.length && dist(e.pos, e.sweepPoints[index]) < 1.15) {
        index++;
      }
      e.sweepIndex = index;
      if (index < e.sweepPoints.length) {
        e.state = "hunt";
        e.goal = { ...e.sweepPoints[index] };
        e.goalId = `sweep:${index}`;
        return;
      }
    }
    e.sweepHandledAt = e.sweepOrigin?.t ?? origin?.t ?? g.time;
    e.sweepUntil = undefined;
    e.sweepPoints = undefined;
    e.sweepIndex = 0;
  }

  if (origin && g.time - origin.t < 14 && origin.t > (e.sweepHandledAt ?? -Infinity)) {
    const room = roomAt(origin.pos.x, origin.pos.y);
    const info = ROOMS.find((r) => r.id === room);
    const anchors: Vec[] = [roomAnchor(room)];
    if (info) {
      anchors.push({ x: info.x0 + 0.6, y: info.y0 + 0.6 });
      anchors.push({ x: info.x1 - 0.4, y: info.y1 - 0.4 });
    }
    e.sweepPoints = anchors.filter(
      (p) => !isBlocked(g.map, g.barricades, Math.floor(p.x), Math.floor(p.y), g.airlockSealed)
    );
    if (e.sweepPoints.length > 0) {
      e.sweepIndex = 0;
      e.sweepUntil = g.time + 9;
      e.state = "hunt";
      e.goal = { ...e.sweepPoints[0] };
      e.goalId = "sweep:0";
      say(g, e.name, "[STATUS: They were here. I will look.]", "status", "LOCAL", e.id);
      return;
    }
    e.sweepHandledAt = origin.t;
  }

  // SIGNAL_CUTTER adaptation: with no active target, sever the Bridge comms relay.
  if (
    g.adaptive.learned.includes("SIGNAL_CUTTER") &&
    g.config.aggression >= 0.8 &&
    g.ship.comms.hp > 20
  ) {
    const relay = PROPS.find((pr) => pr.kind === "relay");
    if (relay) {
      e.state = "sabotage";
      e.goal = { x: relay.x + 0.5, y: relay.y + 1.5 };
      e.goalId = "sabotage:relay";
      return;
    }
  }

  e.state = "patrol";
  const nextRoom =
    g.adaptive.learned.includes("FAVOURED_SHELTER") && g.rng.chance(0.65)
      ? hottestCrewRoom(g)
      : randomPatrolRoom(g);
  if (!e.goal || e.goalId !== "patrol") {
    e.goal = roomAnchor(nextRoom);
    e.goalId = "patrol";
  }
}

export function actThreat(g: Game, e: Entity, dt: number) {
  switch (e.state) {
    case "idle":
      break;
    case "sabotage": {
      const relay = PROPS.find((pr) => pr.kind === "relay");
      if (!relay || g.ship.comms.hp <= 20) {
        e.state = "patrol";
        e.goal = null;
        e.goalId = null;
        break;
      }
      const mastPos = { x: relay.x + 0.5, y: relay.y + 0.5 };
      if (dist(e.pos, mastPos) > 1.75) {
        e.goal = { x: relay.x + 0.5, y: relay.y + 1.5 };
        followGoal(g, e, dt, 0.98, true);
      } else {
        e.facing = Math.atan2(mastPos.y - e.pos.y, mastPos.x - e.pos.x);
        if (e.attackCd <= 0) {
          e.attackCd = 1.25;
          e.swingMax = 0.25;
          e.swingT = 0.25;
          sabotageRelay(g, e, 42);
        }
      }
      break;
    }
    case "retreat": {
      const arrived = followGoal(g, e, dt, 1.25, true);
      if (arrived) {
        e.hp = Math.min(e.maxHp, e.hp + 18);
        e.state = "patrol";
        e.goal = null;
      }
      break;
    }    case "escort": {
      const carrier = g.entities.find((c) => c.id === e.goalId);
      if (!carrier || carrier.dead) {
        e.state = "patrol";
        e.goal = null;
        break;
      }
      const cd = dist(e.pos, carrier.pos);
      e.facing = Math.atan2(carrier.pos.y - e.pos.y, carrier.pos.x - e.pos.x);
      e.gesture = Math.max(e.gesture, 0.4);
      if (cd > 8.2) {
        e.goal = { ...carrier.pos };
        followGoal(g, e, dt, 0.85, true);
      } else if (cd < 6.8) {
        moveEntity(g, e, -Math.cos(e.facing), -Math.sin(e.facing), dt, false, 0.55);
      }
      break;
    }
    case "hunt": {

      const target = g.entities.find((c) => c.id === e.goalId);
      if (target && !target.dead) {
        if (canSee(g, e, target, false)) e.goal = { ...target.pos };
        else if (e.memory[target.id]) e.goal = { ...e.memory[target.id].pos };
      }
      const arrived = followGoal(g, e, dt, 1.1, true);
      if (arrived) {
        e.goal = null;
        e.state = "patrol";
      }
      break;
    }
    case "grab": {
      const target = nearestEntity(
        g,
        e,
        1.9,
        (c) =>
          c.faction === "crew" &&
          !c.dead &&
          !c.downed &&
          !c.unconscious &&
          !c.grabbedBy &&
          !c.restrained
      );
      if (target) {
        target.grabbedBy = e.id;
        target.grabT = 0;
        target.struggle = 0;
        target.state = "grab";
        e.state = "choke";
        e.attackCd = 1.4;
        pushSfx(g, "grab", target.pos, 0.9);
        say(g, target.name, "[ALERT: It has me!]", "alert", "LOCAL", target.id);
        say(g, e.name, "[Shh. Be still, little one.]", "threat", "LOCAL", e.id);
        registerHostile(g, e, 0.45);
      } else {
        e.state = "patrol";
        e.goal = null;
      }
      break;
    }
    case "choke": {
      const target = g.entities.find((c) => c.grabbedBy === e.id);
      if (!target) {
        e.state = "patrol";
        break;
      }
      if (target.unconscious || target.dead) {
        target.grabbedBy = null;
        target.draggedBy = e.id;
        e.state = "drag";
        e.goal = roomAnchor("airlock");
        break;
      }
      if (e.stamina <= 8 || (target.grabT > 1.8 && g.rng.chance(dt * 0.18))) {
        throwTarget(g, e, target);
        e.state = "patrol";
        e.goal = null;
      }
      break;
    }
    case "drag": {
      const target = g.entities.find((c) => c.draggedBy === e.id);
      if (!target || target.dead) {
        e.state = "patrol";
        e.goal = null;
        break;
      }
      if (e.goalId === "tuck" && e.goal) {
        const bedPos = e.goal;
        const there = followGoal(g, e, dt, 0.95, true) || dist(e.pos, bedPos) < 1.4;
        if (there) {
          tuckIn(g, e, target, nearestBed(e.pos, 2.6));
          e.state = "patrol";
          e.goal = null;
          e.goalId = null;
          e.attackCd = 2.5;
        }
        break;
      }
      if (isInAirlock(target.pos)) {
        target.draggedBy = null;
        e.state = "eject";
        e.goal = { ...AIRLOCK_STAND_POS };
        e.goalId = target.id;
        break;
      }
      e.goal = roomAnchor("airlock");
      const arrived = followGoal(g, e, dt, 0.95, true);
      if (arrived) {
        target.draggedBy = null;
        e.state = "patrol";
        e.goal = null;
      }
      break;
    }
    case "eject": {
      const target = g.entities.find((c) => c.id === e.goalId);
      if (!target || target.ejected || !isInAirlock(target.pos) || g.ejectT > 0) {
        e.state = "patrol";
        e.goal = roomAnchor("cargo");
        e.goalId = null;
        break;
      }
      e.goal = { ...AIRLOCK_STAND_POS };
      followGoal(g, e, dt, 1.08, true);
      if (dist(e.pos, AIRLOCK_PANEL_POS) < 2.2 && !isInAirlock(e.pos)) {
        startAirlockCycle(g, e, target);
        e.state = "patrol";
        e.goal = roomAnchor("cargo");
        e.goalId = null;
      }
      break;
    }
    default: {
      const arrived = followGoal(g, e, dt, 0.82, true);
      if (arrived || !e.goal) {
        const nextRoom =
          g.adaptive.learned.includes("FAVOURED_SHELTER") && g.rng.chance(0.55)
            ? hottestCrewRoom(g)
            : randomPatrolRoom(g);
        e.goal = roomAnchor(nextRoom);
        e.goalId = "patrol";
      }
      break;
    }
  }
}

// ─── M2.7 cover search: nearest tile Unit 07 cannot see, preferring walls to lean on ───
export function findCoverTile(g: Game, e: Entity, threat: Entity): Vec | null {
  // R6: one search per compartment per 1.5 s is shared by every cowardly NPC.
  const cacheKey = `room:${roomAt(e.pos.x, e.pos.y)}`;
  const cached = g.coverCache[cacheKey];
  if (
    cached &&
    g.time - cached.t < 1.5 &&
    !isBlocked(g.map, g.barricades, Math.floor(cached.pos.x), Math.floor(cached.pos.y), g.airlockSealed) &&
    !lineOfSight(g.map, threat.pos, cached.pos, g.barricades, g.doors) &&
    dist(cached.pos, threat.pos) >= 3.5
  ) {
    return dist(e.pos, cached.pos) < 9 ? { ...cached.pos } : null;
  }
  const cx = Math.floor(e.pos.x);
  const cy = Math.floor(e.pos.y);
  let best: Vec | null = null;
  let bestScore = -Infinity;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (isBlocked(g.map, g.barricades, x, y, g.airlockSealed)) continue;
      if (roomAt(x + 0.5, y + 0.5) === "airlock") continue;
      const cand: Vec = { x: x + 0.5, y: y + 0.5 };
      if (lineOfSight(g.map, threat.pos, cand, g.barricades, g.doors)) continue; // Unit 07 can see this tile
      const dThreat = dist(cand, threat.pos);
      if (dThreat < 3.5) continue;
      const dMe = dist(cand, e.pos);
      const score = Math.min(dThreat, 9) * 0.6 - dMe * 0.5 + (isAdjacentToSolid(x, y) ? 1.2 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
  }
  if (best) g.coverCache[cacheKey] = { pos: { ...best }, t: g.time };
  return best;
}

// ─── M2.7 dwell hysteresis: a fear/fight reaction is held for a beat before calming down ───
const DWELL_STATES = new Set(["flee", "plead", "comply", "fight", "barricade", "hide", "rescue", "search"]);

/** DS container want: nearest unclaimed locker/crate/weaponlocker with something this crew needs. */
function scavengeCandidate(g: Game, e: Entity): Prop | undefined {
  let best: Prop | undefined;
  let bd = 11;
  for (const pr of PROPS) {
    if (pr.kind !== "locker" && pr.kind !== "crate" && pr.kind !== "weaponlocker") continue;
    if (g.looted[pr.id]) continue;
    if (pr.kind === "weaponlocker") {
      // DS: only security (or brave) sign out a sidearm, and only when unarmed.
      if (e.weapon !== "none" || !(e.role === "security" || e.traits.includes("brave"))) continue;
    } else {
      const contents = g.loot[pr.id] ?? {};
      const wanted = (Object.keys(contents) as LootKey[]).some((k) => (contents[k] ?? 0) > 0 && npcWants(e, k));
      if (!wanted) continue;
    }
    const d = dist(e.pos, { x: pr.x + 0.5, y: pr.y + 0.5 });
    if (d < bd) {
      bd = d;
      best = pr;
    }
  }
  return best;
}

export function decideCrewWithDwell(g: Game, e: Entity) {
  const prev = e.state;
  decideCrew(g, e);
  if (e.state === prev) return;
  const calm =
    e.state === "patrol" || e.state === "idle" || e.state === "rest" || e.state === "mess";
  if (DWELL_STATES.has(prev) && calm && !e.grabbedBy && g.time - (e.stateSince ?? 0) < 1.2) {
    e.state = prev;
    return;
  }
  e.stateSince = g.time;
}

/** True when a neighbouring tile holds a solid prop: a place to lean for cover. */
function isAdjacentToSolid(x: number, y: number): boolean {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
    PROPS.some((p) => p.solid && p.x === x + dx && p.y === y + dy)
  );
}

// ─── M2.8 crew autonomy & hazard helpers ─────────────────────────────────────
const SHUTTLE_CREW = new Set(["brave", "loyal", "engineer", "security"]);

/**
 * Crew abandon the shift when they are on their own: the player is out of
 * action (down, unconscious, dead, or ejected) or Unit 07 is already contained.
 * Crew stop treating the player as load-bearing and save themselves.
 */
function shouldAbandon(g: Game): boolean {
  const player = getPlayer(g);
  if (!player) return true;
  if (
    player.faction === "crew" &&
    (player.downed || player.dead || player.unconscious || player.ejected)
  ) {
    return true;
  }
  const threat = getThreat(g);
  return !threat || threat.dead || threat.ejected || threat.restrained;
}

/** Nearest seen or remembered corpse that still has implants worth taking. */
function salvageCorpse(g: Game, e: Entity): Entity | undefined {
  return nearestEntity(
    g,
    e,
    14,
    (c) =>
      c.faction === "crew" &&
      c.dead &&
      !c.ejected &&
      !c.draggedBy &&
      (c.cyber.length > 0 || c.looseCyber.length > 0) &&
      c.id !== g.playerId &&
      (canSee(g, e, c, true) || !!e.memory[c.id]?.dead),
    true // corpses are dead — must opt in to include them
  );
}

function morgueDrawer(): Vec {
  const drawer = PROPS.find((p) => p.kind === "morgue");
  // Stand beside the drawer, not on its solid tile.
  return drawer ? { x: drawer.x - 1 + 0.5, y: drawer.y + 0.5 } : roomAnchor("medbay");
}

function bridgeConsole(): Vec {
  const console_ = PROPS.find((p) => p.kind === "console" && p.room === "bridge");
  return console_ ? { x: console_.x + 0.5, y: console_.y + 1.4 } : roomAnchor("bridge");
}

/** Crew avoid an armed colleague they can actually see threatening others. */
function isHazard(g: Game, e: Entity, other: Entity): boolean {
  return (
    other.id !== e.id &&
    other.faction === "crew" &&
    (other.crewDistrust ?? 0) >= 0.6 &&
    other.weapon === "pistol" &&
    !other.dead &&
    canSee(g, e, other, false) &&
    dist(e.pos, other.pos) < 6
  );
}
