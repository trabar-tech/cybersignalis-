// ─── HOLLOW VESSEL · SS13-style forensic Examine & context prompts ───────────
// Respects line-of-sight: occluded entities return transponder-only dossiers
// instead of leaking live vitals or exact coordinates.

import { CYBERWARE, ROLE_INFO, clamp, dist, rand } from "./catalog";
import { describeLook, describeWounds } from "./person";
import {
  DOORS,
  PROPS,
  barricadeKey,
  barricadeStage,
  isInAirlock,
  roomAt,
  roomName,
} from "./ship";
import {
  canSee,
  canSprint,
  encumbranceOf,
  getPlayer,
  hesitation,
  hesitationRung,
  isHolding,
  nearestBed,
  nearestDoor,
  nearestEntity,
  nearestProp,
} from "./sim";
import { dutyPhaseOf } from "./social";
import type { Entity, ExamineReport, ExamineTarget, Game, Vec } from "./types";

export function examineReport(g: Game, e: Entity): ExamineReport {
  const p = getPlayer(g);
  const isSelf = p?.id === e.id;
  const visible = isSelf || !p || canSee(g, p, e, true);

  // Occluded dossier: no omniscient leak of live HP/room/state
  if (!visible && p) {
    const mem = p.memory[e.id];
    const age = mem ? Math.max(0, Math.round(g.time - mem.t)) : null;
    return {
      id: e.id,
      target: { kind: "entity", id: e.id },
      title: e.inMorgue ? "IN MORGUE" : e.ejected ? "EJECTED" : mem ? "SIGNAL LOST" : "NO VISUAL",
      subject: e.name,
      role: ROLE_INFO[e.role].name,
      status: e.inMorgue
        ? "MEDBAY · COLD STORAGE"
        : mem
          ? `LAST SEEN · ${roomName(roomAt(mem.pos.x, mem.pos.y))} (${age}s AGO)`
          : "OUTSIDE LINE OF SIGHT",
      vitals: [
        { label: "VISUAL", value: e.inMorgue ? "STORED" : "NONE", tone: "warn" },
        { label: "CONF", value: e.inMorgue ? "100%" : mem ? `${Math.round(mem.confidence * 100)}%` : "0%", tone: "warn" },
      ],
      body: [
        e.inMorgue
          ? "Remains logged inside the Medbay refrigerated morgue drawer. Any unharvested implants were transferred to cold storage."
          : e.ejected
            ? "Transponder drifted past outer hull range following airlock depressurisation."
            : mem
            ? `No active sightline. Last recorded silhouette in ${roomName(roomAt(mem.pos.x, mem.pos.y))}, ${age}s ago (${mem.action.toUpperCase()}).`
            : "Bulkheads block optical inspection. Move within sightline to run a forensic examine.",
        e.faction === "threat" && g.adaptive.learned.length > 0
          ? `Ship telemetry logs behavioural adaptations: ${g.adaptive.learned.join(", ")}.`
          : "Live vitals suppressed until direct visual contact.",
      ],
      implants: ["Optical scan unavailable through bulkhead."],
      assessment: "Establish line of sight before committing.",
      actions: [],
    };
  }

  // Display-only optical-scan noise (never feeds back into simulation state), so it
  // intentionally stays on the unseeded Math.random helper.
  const jitter = () => (p && p.sync >= 45 ? Math.round(rand(-3, 3)) : 0);
  const vitals: ExamineReport["vitals"] = [
    {
      label: "HP",
      value: `${Math.max(0, Math.round(e.hp) + jitter())}`,
      tone: e.hp > 60 ? "good" : e.hp > 25 ? "warn" : "bad",
    },
    {
      label: "BLEED",
      value: `${clamp(Math.round(e.bleed) + jitter(), 0, 100)}`,
      tone: e.bleed > 35 ? "bad" : e.bleed > 0 ? "warn" : "good",
    },
    {
      label: "STRESS",
      value: `${clamp(Math.round(e.stress) + jitter(), 0, 100)}`,
      tone: e.stress > 65 ? "bad" : e.stress > 35 ? "warn" : "good",
    },
    {
      label: "O₂",
      value: `${clamp(Math.round(e.o2), 0, 100)}`,
      tone: e.o2 > 60 ? "good" : e.o2 > 25 ? "warn" : "bad",
    },
    {
      label: "FATIGUE",
      value: `${clamp(Math.round(e.fatigue), 0, 100)}`,
      tone: e.fatigue > 70 ? "bad" : e.fatigue > 40 ? "warn" : "good",
    },
    {
      label: e.faction === "threat" ? "ADAPT" : "SYNC",
      value: e.faction === "threat" ? `${g.adaptive.learned.length}/3` : `${Math.round(e.sync)}%`,
      tone:
        e.faction === "threat"
          ? g.adaptive.learned.length >= 2
            ? "bad"
            : "warn"
          : e.sync >= 85
            ? "bad"
            : e.sync >= 45
              ? "warn"
              : "good",
    },
  ];

  const body: string[] = [];
  const room = roomName(roomAt(e.pos.x, e.pos.y));
  body.push(
    `Located in ${room} (${e.downed || e.dead ? "prone on the grating" : "upright"}, load ${encumbranceOf(g, e).toFixed(1)} kg).`
  );
  body.push(describeLook(e));
  if (e.tuckedT > 0) body.push("Laid in a bunk under a thermal blanket, tucked to the chin. Breathing slow and even.");
  if (e.dead) {
    body.push(
      "No carotid pulse. Corneal reflex absent. Deck plates beneath the torso are slick and cooling."
    );
  } else if (e.unconscious) {
    body.push("Unconscious from hypoxic compression. Shallow chest rise; pupils sluggish.");
  } else if (e.downed) {
    body.push("Incapacitated on the deck. Fingers scraping bulkhead seams; wet, ragged breathing.");
  } else if (e.gesture > 0) {
    body.push("Palms / manipulators held visibly open in a deliberate non-hostile stand-down posture.");
  } else {
    body.push("Conscious and mobile. Weight shifted low, eyes tracking corridor sightlines.");
  }

  if (e.bleed > 40)
    body.push("Severe arterial haemorrhage soaking through coveralls and pooling on the grate.");
  else if (e.bleed > 5) body.push("Fresh lacerations weeping dark venous blood.");
  else if (e.bandaged)
    body.push("Field gauze wrapped tight over recent trauma; stain has stopped spreading.");

  for (const line of describeWounds(e)) body.push(line);
  if (e.restrained) body.push("Wrists cinched behind the spine with heavy industrial zip ties.");
  if (e.grabbedBy) body.push("Pinned in a close-quarters chokehold; boots kicking off the deck.");  if (e.draggedBy && e.carried) body.push("Carried in someone's arms, head resting on a shoulder. Boots swing loose with each step.");
  else if (e.draggedBy) body.push("Being hauled by the collar; heels smearing twin tracks in the grime.");

  if (e.weapon === "pistol")
    body.push(`Issued 9mm sidearm (${e.ammo} rounds in magazine${e.secondaryWeapon !== "none" ? `, backup ${e.secondaryWeapon}` : ""}).`);
  if (e.weapon === "wrench")
    body.push("Carrying a heavy drop-forged pipe wrench stained with hydraulic grease.");
  if (e.weapon === "scalpel") body.push("Holding a monofilament surgical scalpel.");
  if (e.weapon === "claws")
    body.push("Distal manipulators terminate in elongated black myomer talons.");  if (e.traits.length > 0) {
    body.push(`Service dossier traits: ${e.traits.map((t) => t.toUpperCase()).join(" · ")}.`);
  }
  const rel = g.relationships[e.name];
  if (rel && rel.shifts > 0) {
    body.push(
      `Crew dossier: ${rel.shifts} shift(s) flown together.${
        rel.trust > 0 ? ` Trust ${rel.trust}.` : ""
      }${rel.kills > 0 ? ` Grudge: ${rel.kills} kill(s) on their conscience.` : ""}`
    );
  }
  if (e.rememberedKindness) {
    body.push("Remembers Unit 07 carrying them to a bunk and tucking them in. It is hard to be afraid of that.");
  }
  if ((e.friendlyFire ?? 0) > 0) {
    const distrustPct = Math.round((e.crewDistrust ?? 0) * 100);
    body.push(
      `Drawn on colleagues: ${e.friendlyFire} incident(s) · crew distrust ${distrustPct}%${
        (e.crewDistrust ?? 0) >= 0.6 ? " (treated as an armed hazard)." : "."
      }`
    );
  }

  if (e.faction === "threat") {
    body.push(
      "Towering Replika-class biomechanical frame (2.18 m). Porcelain faceplate scarred; serial plate gouged bare by hand."
    );
    if (g.adaptive.learned.length > 0) {
      body.push(`Observed tactical adaptations: ${g.adaptive.learned.join(", ")}.`);
    }
  } else {
    if (e.dutyWatch) {
      body.push(
        `Duty roster: Watch ${e.dutyWatch.toUpperCase()} · scheduled ${dutyPhaseOf(e, g.time).toUpperCase()}.`
      );
    }
    body.push(
      `Threat perception: ${hesitationRung(e)} (hesitation ${Math.round(hesitation(e) * 100)}%).`
    );
    if (e.syncDrift > 2) {
      body.push(`Neural sync drift residue: +${e.syncDrift.toFixed(1)}% above baseline mount load.`);
    }
  }

  const implants = e.cyber.map((c) => `${CYBERWARE[c].name} — ${CYBERWARE[c].anatomy}`);
  if (!implants.length) implants.push("No active cyberware mounts detected.");

  let assessment = "Baseline operational.";
  if (e.dead)
    assessment = e.cyber.length
      ? "Non-viable. Cyberware salvage viable — haul to Medbay or extract in the field."
      : "Non-viable. No salvageable implants remain.";
  else if (e.unconscious)
    assessment = "Airway compromised but alive. Ideal window to apply zip ties.";
  else if (e.downed)
    assessment = "Critical bleed-out window. Apply bandage or restrain immediately.";
  else if (e.faction === "threat")
    assessment =
      "Superior CQC mass. Do not duel 1-on-1; use lures, barricades, focus-fire, zip ties, and the Airlock.";
  else if (hesitationRung(e) === "COMPLY")
    assessment = "Compliant — convinced Unit 07 will spare those who yield the corridor.";
  else if (hesitationRung(e) === "HESITATE")
    assessment = "Hesitating — weapon raised defensively, unwilling to fire first.";

  const near = !!p && !p.dead && !p.downed && dist(p.pos, e.pos) < 2.8;
  const actions: ExamineReport["actions"] = [];
  if (p && !isSelf) {
    if (
      !e.dead &&
      e.faction === "crew" &&
      p.faction === "crew" &&
      (e.bleed > 0 || e.downed || e.hp < e.maxHp || e.wounds.some((w) => w.kind === "fracture" && !w.splint)) &&
      p.inventory.bandages > 0
    ) {
      const hasFrac = e.wounds.some((w) => w.kind === "fracture" && !w.splint) && p.inventory.scrap > 0;
      actions.push({
        id: "bandage_ally",
        label: hasFrac ? "SPLINT FRACTURE (1 SCRAP)" : "DRESS WOUNDS (1 BANDAGE)",
        enabled: near,
      });
    }
    if (
      !e.dead &&
      e.faction === "crew" &&
      p.faction === "threat" &&
      (e.bleed > 5 || e.downed || e.unconscious)
    ) {
      actions.push({ id: "tend_ally", label: "TEND WOUNDS (GENTLE)", enabled: near });
    }
    if (e.dead || e.downed || e.unconscious || e.restrained) {
      if (e.draggedBy === p.id) {
        actions.push({ id: "drag", label: e.carried ? "SET DOWN" : "RELEASE BODY", enabled: true });
      } else if (p.faction === "threat") {
        actions.push({ id: "carry", label: "CRADLE & CARRY", enabled: near });
      } else {
        actions.push({ id: "drag", label: "DRAG BODY (+6 kg)", enabled: near });
        actions.push({ id: "carry", label: "CARRY IN ARMS (⇧E)", enabled: near });
      }
    }
    if (!e.dead && (e.downed || e.unconscious) && !e.restrained && p.inventory.ties > 0) {
      actions.push({ id: "restrain", label: "ZIP-TIE WRISTS (1 TIE)", enabled: near });
    }
    if (!e.ejected && isInAirlock(e.pos) && !isInAirlock(p.pos)) {
      actions.push({ id: "eject", label: "CYCLE AIRLOCK", enabled: near });
    }
    if ((e.dead || e.downed) && e.cyber.length > 0 && p.faction === "crew") {
      actions.push({
        id: "harvest",
        label: `HARVEST ${CYBERWARE[e.cyber[0]].short}`,
        enabled: near,
      });
    }
  }

  return {
    id: e.id,
    target: { kind: "entity", id: e.id },
    title: e.dead ? "DECEASED" : e.downed ? "DOWNED" : e.unconscious ? "UNCONSCIOUS" : "MOBILE",
    subject: e.name,
    role: ROLE_INFO[e.role].name,
    status: `${e.callsign} · ${room}`,
    vitals,
    body,
    implants,
    assessment,
    actions,
  };
}

export function examineAny(g: Game, target: ExamineTarget): ExamineReport | null {
  const p = getPlayer(g);
  if (target.kind === "entity") {
    const e = g.entities.find((x) => x.id === target.id);
    return e ? examineReport(g, e) : null;
  }

  if (target.kind === "prop") {
    const pr = PROPS.find((x) => x.id === target.id);
    if (!pr) return null;
    const near =
      !!p && !p.dead && !p.downed && Math.hypot(pr.x + 0.5 - p.pos.x, pr.y + 0.5 - p.pos.y) < 2.8;
    const body: string[] = [
      `Station fixture bolted to ${roomName(pr.room)} deck (${pr.x}, ${pr.y}).`,
    ];
    const implants: string[] = [];
    const actions: ExamineReport["actions"] = [];
    let assessment = "Operational shipboard fixture.";
    const vitals: ExamineReport["vitals"] = [
      { label: "HULL", value: `${g.ship.integrity}%`, tone: g.ship.integrity > 60 ? "good" : "warn" },
      { label: "O₂", value: `${g.ship.o2Level}%`, tone: g.ship.o2Level > 50 ? "good" : "bad" },
    ];

    if (pr.id === "surgery") {
      body.push(
        "Stainless surgical slab with cranial clamps, bone saw armature, and neural splice leads."
      );
      body.push(
        g.ship.autoclaveCharged
          ? "Instruments freshly autoclaved — surgical bleed complication minimised."
          : "Tray instruments unsterilised — run the Autoclave first or expect heavy bleeding."
      );
      if (p && p.looseCyber.length > 0) {
        for (const c of p.looseCyber) {
          implants.push(`READY IN POUCH: ${CYBERWARE[c].name} (${CYBERWARE[c].effect})`);
          actions.push({
            id: `install:${c}`,
            label: `INSTALL ${CYBERWARE[c].short}`,
            enabled: near,
          });
        }
        assessment = "Ready for cybernetic splice procedure.";
      } else {
        implants.push("No loose implants in pouch. Harvest a corpse or check the Morgue Drawer.");
        assessment = "Awaiting harvested cyberware.";
      }
    } else if (pr.kind === "morgue") {
      body.push(
        "Four-tier refrigerated cadaver bank humming at 2°C. Condensation beads on the latches."
      );
      if (g.morgueStorage.length > 0) {
        g.morgueStorage.forEach((c) => implants.push(`COLD STORAGE: ${CYBERWARE[c].name}`));
        actions.push({
          id: "service_prop",
          label: "RETRIEVE IMPLANT",
          enabled: near && p?.faction === "crew",
        });
        assessment = `${g.morgueStorage.length} viable implant(s) preserved on ice.`;
      } else {
        implants.push("All cold-storage trays stripped.");
        assessment = "Empty.";
      }
    } else if (pr.id === "airlock-panel") {
      const occupants = g.entities.filter((e) => !e.ejected && isInAirlock(e.pos));
      body.push(
        "Exterior dual-interlock decompression manifold mounted beside D-AIRLOCK. Seals the inner hatch during cycle."
      );
      if (occupants.length > 0) {
        body.push(`Chamber sensors detect: ${occupants.map((o) => o.name).join(", ")}.`);
      } else {
        body.push("Chamber sensors clear — no mass on the grating.");
      }
      if (g.ejectT > 0) {
        body.push(`ACTIVE DEPRESSURISATION: ${g.ejectT.toFixed(1)}s until outer doors blow!`);
        actions.push({ id: "abort_airlock", label: "EMERGENCY ABORT", enabled: near });
        assessment = "CYCLING — ABORT NOW TO SPARE OCCUPANT.";
      } else {
        actions.push({
          id: "service_prop",
          label: "SEAL & CYCLE AIRLOCK",
          enabled: near && occupants.length > 0,
        });
        assessment = "Lure, throw, or drag a target inside the Airlock, then cycle from here.";
      }
    } else if (pr.kind === "conduit" || pr.kind === "scrubber" || pr.kind === "reactor") {
      const nodeHp =
        pr.kind === "scrubber"
          ? g.ship.scrubber.hp
          : pr.kind === "reactor"
            ? g.ship.reactor.hp
            : g.ship.conduits.find((c) => c.x === pr.x && c.y === pr.y)?.hp ?? 100;
      vitals.push({
        label: "NODE",
        value: `${Math.round(nodeHp)}%`,
        tone: nodeHp > 75 ? "good" : nodeHp > 40 ? "warn" : "bad",
      });
      body.push(
        nodeHp < 80
          ? "Arcing relay contacts smell of ozone and scorched insulation."
          : "Telemetry LEDs steady green."
      );
      actions.push({ id: "service_prop", label: `REPAIR ${pr.label}`, enabled: near });
      assessment = nodeHp < 80 ? "Requires immediate maintenance." : "Nominal.";
    } else if (pr.kind === "relay") {
      const relayHp = g.ship.comms.hp;
      vitals.push({
        label: "RELAY",
        value: `${Math.round(relayHp)}%`,
        tone: relayHp > 60 ? "good" : relayHp > 20 ? "warn" : "bad",
      });
      body.push(
        "Bridge-mounted relay mast feeding the crew's helmet radios. Its status lamps double as signal bars.",
        relayHp > 60
          ? "Carrier wave strong. Reports reach the whole hull."
          : relayHp > 20
            ? "Carrier is breaking into static. Only nearby radios can hear a report."
            : "Dead carrier - no crew radio across compartments. Local voices and PA still carry."
      );
      actions.push({
        id: "service_prop",
        label: p?.faction === "threat" ? `SABOTAGE ${pr.label}` : `REPAIR ${pr.label}`,
        enabled: near && (p?.faction === "threat" ? relayHp > 0 : relayHp < 99),
      });
      assessment =
        relayHp > 60
          ? p?.faction === "threat"
            ? "Active crew radio net. Sever it to isolate the compartments."
            : "Nominal."
          : relayHp > 20
            ? "Degraded radio range (12 m, no relay hops) — repair when safe."
            : "Radio offline. Repair urgently.";
    } else {
      body.push(
        g.looted[pr.id]
          ? "Drawers and latches already turned out."
          : "Industrial stowage fixture; latch intact."
      );
      actions.push({ id: "service_prop", label: `INTERACT (${pr.label})`, enabled: near });
    }

    return {
      id: pr.id,
      target,
      title: pr.kind.toUpperCase(),
      subject: pr.label,
      role: roomName(pr.room),
      status: `GRID (${pr.x}, ${pr.y})`,
      vitals,
      body,
      implants: implants.length ? implants : ["N/A — mechanical fixture."],
      assessment,
      actions,
    };
  }

  if (target.kind === "door") {
    const d = g.doors.find((x) => x.id === target.id);
    if (!d) return null;
    const b = g.barricades[barricadeKey(d.x, d.y)];
    const stage = barricadeStage(b);
    const sealed = g.airlockSealed && d.id === "D-AIRLOCK";
    const near =
      !!p && !p.dead && !p.downed && Math.hypot(d.x + 0.5 - p.pos.x, d.y + 0.5 - p.pos.y) < 2.5;
    return {
      id: d.id,
      target,
      title: sealed
        ? "MAG-SEALED"
        : stage !== "NONE"
          ? `${stage} BARRICADE`
          : d.hp <= 0
            ? "BREACHED HATCH"
            : d.open
              ? "OPEN HATCH"
              : "CLOSED HATCH",
      subject: d.label,
      role: "BULKHEAD HATCH",
      status: `GRID (${d.x}, ${d.y})`,
      vitals: [
        {
          label: "HATCH",
          value: `${Math.round(d.hp)}/140`,
          tone: d.hp <= 0 ? "bad" : d.hp < 70 ? "warn" : "good",
        },
        {
          label: "BRACING",
          value: b ? `${Math.round(b.hp)}/${b.max}` : "0/60",
          tone: stage === "INTACT" ? "good" : stage === "SPLINTERED" ? "warn" : "bad",
        },
      ],
      body: [
        sealed
          ? "Magnetic interlock engaged for active airlock cycle. Reinforced viewport shows the chamber."
          : stage === "INTACT"
            ? "Welded scrap cross-members seal both sightlines and passage. Takes multiple heavy strikes to breach."
            : stage === "SPLINTERED"
              ? "Buckled scrap plating hangs by one bolt — sightlines leak through the gap and one more blow shatters it."
              : d.hp <= 0
            ? "Blown off its runners — nothing left to open or close."
            : d.open
              ? "Unbarricaded pressure hatchway, currently open. Slam it shut with [O] while sprinting."
              : "Dogged shut. Seals both passage and sightlines; crews will crank it open on approach.",
      ],
      implants: ["Requires 1× SCRAP to brace or reinforce."],
      assessment: sealed
        ? "Locked until cycle ends or is aborted."
        : stage === "NONE"
          ? "Exposed choke-point."
          : stage === "SPLINTERED"
            ? "Failing containment — reinforce or fall back."
            : "Holding.",
      actions: sealed
        ? []
        : [
            {
              id: "barricade_door",
              label: b
                ? b.hp < b.max
                  ? "REINFORCE (1 SCRAP)"
                  : "PRY OPEN (+1 SCRAP)"
                : "BARRICADE (1 SCRAP)",
              enabled: near,
            },
          ],
    };
  }

  const dec = g.decals.find((x) => x.id === target.id);
  if (!dec) return null;
  const age = Math.max(0, Math.round(g.time - dec.t));
  return {
    id: `decal-${dec.id}`,
    target,
    title: "FORENSIC TRACE",
    subject:
      dec.kind === "blood_pool"
        ? "COAGULATING BLOOD POOL"
        : dec.kind === "drag_streak"
          ? "SMEARED DRAG TRAIL"
          : dec.kind === "splinter"
            ? "SHATTERED HATCH BRACING"
            : dec.kind === "scorch"
              ? "BALLISTIC RICOCHET SCORCH"
              : "ARTERIAL BLOOD SPATTER",
    role: roomName(dec.room),
    status: age > 90 ? "COLD (>90s OLD)" : `FRESH (${age}s OLD)`,
    vitals: [
      { label: "AGE", value: `${age}s`, tone: age < 30 ? "bad" : "warn" },
      { label: "SECTOR", value: roomName(dec.room), tone: "warn" },
    ],
    body: [
      dec.kind === "drag_streak"
        ? `Twin heel smears and dark droplets dragged along heading ${Math.round((dec.angle * 180) / Math.PI)}°.`
        : dec.kind === "splinter"
          ? "Sheared bolts and bent scrap bracing torn from the hatch frame by extreme mechanical torque."
          : dec.kind === "scorch"
            ? "Fresh copper-jacket gouge and powder burn against painted steel."
            : `Dark biological spatter across the floor grating. Viscosity indicates trauma ~${age}s ago.`,
      `Forensic tag match: ${dec.subject}.`,
    ],
    implants: ["No hardware present."],
    assessment:
      age < 35 ? "Fresh trace — subject or threat is nearby." : "Older trace from earlier in the shift.",
    actions: [],
  };
}

/** LOS-respecting target picker: visible entity/corpse → hatch → prop → forensic decal. */
export function pickExamineTarget(g: Game, world: Vec): ExamineTarget | null {
  const p = getPlayer(g);
  let bestE: Entity | undefined;
  let bd = 1.05;
  for (const e of g.entities) {
    if (e.ejected) continue;
    if (p && e.id !== p.id && !canSee(g, p, e, true)) continue;
    const d = dist(e.pos, world);
    if (d < bd) {
      bd = d;
      bestE = e;
    }
  }
  if (bestE) return { kind: "entity", id: bestE.id };

  for (const d of DOORS) {
    if (Math.hypot(d.x + 0.5 - world.x, d.y + 0.5 - world.y) < 0.85) {
      return { kind: "door", id: d.id };
    }
  }
  for (const pr of PROPS) {
    if (Math.hypot(pr.x + 0.5 - world.x, pr.y + 0.5 - world.y) < 0.85) {
      return { kind: "prop", id: pr.id };
    }
  }
  for (let i = g.decals.length - 1; i >= 0; i--) {
    const dec = g.decals[i];
    if (dist(dec.pos, world) < 0.8) {
      return { kind: "decal", id: dec.id };
    }
  }
  return null;
}

export function contextPrompt(g: Game): { key: string; label: string } | null {
  const p = getPlayer(g);
  if (!p || p.dead) return null;
  if (p.downed) return { key: "1–5", label: "DOWNED — RADIO FOR CREW TRIAGE" };
  if (p.grabbedBy) {
    return {
      key: "SPACE",
      label: p.struggle >= 80 ? "HEAVE NOW — PERFECT BREAK!" : "TAP TO STRUGGLE FREE!",
    };
  }
  const held = isHolding(g, p);
  if (held) return { key: "SPC / T", label: `HOLDING ${held.callsign} — CHOKE / THROW` };
  if (p.workT > 0) return { key: "WASD", label: `${p.workLabel} (MOVE TO CANCEL)` };
  const dragged = g.entities.find((e) => e.draggedBy === p.id);
  if (dragged) {
    const nearMorgue =
      dragged.dead &&
      p.faction !== "threat" &&
      PROPS.some(
        (pr) =>
          pr.kind === "morgue" && Math.hypot(pr.x + 0.5 - p.pos.x, pr.y + 0.5 - p.pos.y) < 2.4
      );
    if (nearMorgue) return { key: "E", label: `STORE ${dragged.callsign} IN MORGUE` };
    const bed =
      dragged.faction === "crew" &&
      !dragged.dead &&
      (p.faction === "threat" || dragged.carried)
        ? nearestBed(p.pos, 2.2)
        : undefined;
    if (bed) return { key: "E", label: `TUCK ${dragged.callsign} INTO ${bed.label}` };
    return {
      key: "E",
      label: dragged.carried || p.faction === "threat" ? `SET DOWN ${dragged.callsign}` : `RELEASE ${dragged.callsign}`,
    };
  }

  const body = nearestEntity(
    g,
    p,
    1.95,
    (e) => e.dead || e.downed || e.unconscious || e.restrained,
    true
  );
  if (body) {
    if (!body.dead && p.inventory.ties > 0 && body.faction === "threat" && !body.restrained)
      return { key: "R", label: "ZIP-TIE UNIT 07" };
    if (p.faction === "threat") {
      return {
        key: "E",
        label: `CARRY ${body.callsign}${!body.dead && body.bleed > 5 ? " · [B] TEND" : ""} · [F] EXAMINE`,
      };
    }
    return {
      key: "E",
      label: `DRAG ${body.callsign}${body.dead ? " (CORPSE)" : ""} · [⇧E] CARRY · [F] EXAMINE`,
    };
  }

  const prop = nearestProp(p, 1.95);
  if (prop) {
    if (prop.id === "surgery") {
      return {
        key: "E",
        label: p.looseCyber.length
          ? `SPLICE ${CYBERWARE[p.looseCyber[0]].short}`
          : "SURGICAL TABLE ([F] EXAMINE)",
      };
    }
    if (prop.kind === "morgue") {
      return {
        key: "E",
        label: g.morgueStorage.length
          ? `SALVAGE IMPLANT (${g.morgueStorage.length})`
          : "MORGUE (EMPTY)",
      };
    }
    if (prop.id === "airlock-panel") {
      if (g.ejectT > 0) return { key: "E", label: "ABORT AIRLOCK CYCLE!" };
      const occ = g.entities.filter((e) => !e.ejected && isInAirlock(e.pos)).length;
      return { key: "E", label: occ > 0 ? `SEAL & CYCLE AIRLOCK (${occ})` : "AIRLOCK CONTROL (EMPTY)" };
    }
    if (prop.kind === "locker" || prop.kind === "crate" || prop.kind === "weaponlocker")
      return {
        key: "E",
        label: g.looted[prop.id] ? `${prop.label} (EMPTY)` : `SEARCH ${prop.label}`,
      };
    if (prop.kind === "bed" || prop.kind === "bunk") return { key: "E", label: `REST (${prop.label})` };
    if (prop.kind === "relay" && p.faction === "threat")
      return { key: "E", label: g.ship.comms.hp > 0 ? "SABOTAGE COMMS RELAY" : "COMMS RELAY (SEVERED)" };
    if (prop.kind === "scrubber" || prop.kind === "conduit" || prop.kind === "reactor" || prop.kind === "relay")
      return { key: "E", label: `REPAIR ${prop.label}` };
    if ((prop.kind === "console" && prop.room === "bridge") || prop.kind === "chair")
      return { key: "E", label: "ARM ESCAPE SHUTTLE" };
    return { key: "E", label: prop.label };
  }

  const door = nearestDoor(g, p, 1.95);
  if (door) {
    if (g.airlockSealed && door.id === "D-AIRLOCK") {
      return { key: "—", label: "AIRLOCK MAG-SEALED" };
    }
    const b = g.barricades[barricadeKey(door.x, door.y)];
    if (!b && door.hp > 0) {
      if (door.open) {
        return g.input.sprint && canSprint(g, p) && p.stamina >= 10
          ? { key: "O", label: `SLAM ${door.label}` }
          : { key: "O", label: `CLOSE ${door.label}` };
      }
      return { key: "O", label: `OPEN ${door.label}` };
    }
    return {
      key: "E",
      label: b
        ? b.hp < b.max
          ? "REINFORCE HATCH (1 SCRAP)"
          : "PRY BARRICADE (+1 SCRAP)"
        : "BARRICADE HATCH (1 SCRAP)",
    };
  }
  return null;
}
