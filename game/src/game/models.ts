// ─── HOLLOW VESSEL · character models ────────────────────────────────────────
// PZ-proportioned crew (chunky boots, coveralls, readable hair + role trim) and
// a tall SIGNALIS-style Replika (bone plating, black bob, porcelain face).
// Everything is drawn procedurally from Appearance, pose, wounds and facing.

import { worldDirToIso } from "./camera";
import { partSeverity } from "./person";
import { onVentTile } from "./ship";
import type { Entity, Game } from "./types";

type Ctx = CanvasRenderingContext2D;

function tint(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

function limb(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, col: string) {
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function hairCap(ctx: Ctx, e: Entity, hy: number, r: number, away: boolean, dx: number) {
  const { hair, hairStyle } = e.look;
  ctx.fillStyle = hairStyle === "cap" ? tint(e.look.suit, 18) : hair;
  if (away) {
    ctx.beginPath();
    ctx.arc(0, hy, r + 0.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, hy - 0.6, r + 0.5, Math.PI * 1.02, Math.PI * 1.98);
    ctx.closePath();
    ctx.fill();
  }
  if (hairStyle === "bob" || hairStyle === "long") {
    const len = hairStyle === "long" ? r * 2.3 : r * 1.25;
    ctx.fillRect(-r - 0.6, hy - 1, 2.4, len);
    ctx.fillRect(r - 1.8, hy - 1, 2.4, len);
    if (!away) ctx.fillRect(-r + 0.5, hy - r + 0.6, r * 2 - 1, 2.2); // fringe
  } else if (hairStyle === "bun") {
    ctx.beginPath();
    ctx.arc(-dx * 3, hy - r - 1.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (hairStyle === "cap" && !away) {
    ctx.fillRect(-r + dx * 3 - 1, hy - 2.4, r * 2 + 2, 1.8); // brim
  } else if (hairStyle === "buzz") {
    ctx.globalAlpha = 0.55;
    ctx.fillRect(-r + 1, hy - r + 0.5, r * 2 - 2, 1.5);
    ctx.globalAlpha = 1;
  }
}

function woundMarks(ctx: Ctx, e: Entity, pts: Record<string, [number, number]>) {
  if (!e.wounds.length) return;
  const sev = partSeverity(e);
  for (const key of Object.keys(pts)) {
    const s = sev[key as keyof typeof sev];
    if (!s || s.sev < 12) continue;
    const [px, py] = pts[key];
    if (s.splint) {
      ctx.fillStyle = "rgba(214,164,74,0.95)";
      ctx.fillRect(px - 1.1, py - 3.4, 2.2, 6.8);
      ctx.fillStyle = "rgba(226,220,204,0.9)";
      ctx.fillRect(px - 2.4, py - 1.1, 4.8, 2.2);
    } else if (s.bandaged) {
      ctx.fillStyle = "rgba(226,220,204,0.9)";
      ctx.fillRect(px - 2.6, py - 1.2, 5.2, 2.4);
    } else {
      ctx.fillStyle = `rgba(150,26,22,${Math.min(0.95, 0.45 + s.sev / 140)})`;
      ctx.beginPath();
      ctx.ellipse(px, py, 2.2 + s.sev / 45, 1.6 + s.sev / 60, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ─── crew ────────────────────────────────────────────────────────────────────
function drawCrewStanding(ctx: Ctx, e: Entity, g: Game): number {
  const L = e.look;
  const s = L.height;
  const b = L.build;
  const dir = worldDirToIso(e.facing);
  const away = dir.y < -0.2;
  const flash = e.hitFlashT > 0;
  const suit = flash ? "#efe6d4" : L.suit;
  const dark = flash ? "#d8cfbd" : tint(L.suit, -22);
  const skin = flash ? "#fff" : L.skin;
  const moving = e.state !== "idle" && e.state !== "plead" && e.state !== "comply" && e.workT <= 0;
  const stride = moving ? Math.sin(e.animT) * 4 : 0;
  const sev = e.wounds.length ? partSeverity(e) : null;
  const limp = sev ? Math.min(2.5, (sev.legL.sev + sev.legR.sev) / 40) : 0;
  const hunch = e.stress > 70 ? 1.5 : 0;
  const bob = (moving ? Math.abs(Math.sin(e.animT)) * 1.4 : Math.sin(g.time * 1.6 + e.pos.x) * 0.5) + limp * Math.abs(Math.sin(e.animT * 0.5));
  const hipY = -12 * s;
  const shY = -25 * s + bob + hunch;
  const headR = 5.4 * s;
  const headY = shY - headR * 0.9;
  const carried = g.entities.find((x) => x.draggedBy === e.id && x.carried && !x.ejected);
  const handsUp = !carried && (e.gesture > 0 || e.state === "plead" || e.state === "comply");
  const armed = e.weapon !== "none" && !handsUp && !carried;

  // legs + boots
  limb(ctx, -3.2 * b, hipY, -3.6 * b + stride * dir.x * 0.6, -2, 4.6, dark);
  limb(ctx, 3.2 * b, hipY, 3.6 * b - stride * dir.x * 0.6, -2 - limp, 4.6, dark);
  ctx.fillStyle = "#15191b";
  ctx.beginPath();
  ctx.ellipse(-3.6 * b + stride * dir.x * 0.6 + dir.x * 1.2, -0.5, 3.4, 2.1, 0, 0, Math.PI * 2);
  ctx.ellipse(3.6 * b - stride * dir.x * 0.6 + dir.x * 1.2, -0.5 - limp, 3.4, 2.1, 0, 0, Math.PI * 2);
  ctx.fill();

  const aimX = dir.x * 13;
  const aimY = shY + 5 + dir.y * 7;
  const weaponArm = () => {
    if (!armed) return;
    limb(ctx, 6.4 * b * (dir.x >= 0 ? 1 : -1), shY + 3, aimX, aimY, 3.4, suit);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(aimX, aimY, 1.9, 0, Math.PI * 2);
    ctx.fill();
    const lift = e.swingT > 0 ? -7 : 0;
    if (e.weapon === "pistol") {
      limb(ctx, aimX, aimY, aimX + dir.x * 7, aimY + dir.y * 4, 2.6, "#9aa4a8");
      if (e.muzzleT > 0) {
        ctx.fillStyle = "#ffe7a8";
        ctx.beginPath();
        ctx.arc(aimX + dir.x * 10, aimY + dir.y * 6, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (e.weapon === "wrench") {
      limb(ctx, aimX, aimY, aimX + dir.x * 8, aimY + dir.y * 3 - 5 + lift, 2.4, "#a8b2b4");
      ctx.fillStyle = "#c2cbcc";
      ctx.fillRect(aimX + dir.x * 8 - 2, aimY + dir.y * 3 - 8 + lift, 4, 3);
    } else if (e.weapon === "scalpel") {
      limb(ctx, aimX, aimY, aimX + dir.x * 5, aimY + dir.y * 3 - 2, 1.4, "#dff4ee");
    }
  };
  if (away) weaponArm();

  // torso (coverall) with SIGNALIS collar + role stripe
  ctx.fillStyle = suit;
  rrect(ctx, -6.6 * b, shY, 13.2 * b, hipY - shY + 3, 4);
  ctx.fill();
  ctx.fillStyle = flash ? "#fff" : L.trim;
  ctx.fillRect(-6.6 * b + 1, shY + 1, 13.2 * b - 2, 2.2); // collar band
  ctx.fillRect((dir.x >= 0 ? -6.2 : 4.4) * b, shY + 4, 1.8, hipY - shY - 4); // side stripe
  ctx.fillStyle = "#101416";
  ctx.fillRect(-6.6 * b, hipY - 1, 13.2 * b, 1.8); // belt
  if (!away) {
    ctx.fillStyle = "rgba(230,224,208,0.75)";
    ctx.fillRect(1.5 + dir.x * 1.5, shY + 5.5, 3.2, 2); // ID patch
  } else {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(-3.5 * b, shY + 4, 7 * b, 7); // back panel
  }

  // off arm(s) (or bridal carry in both arms)
  const armSwing = moving ? Math.sin(e.animT + Math.PI) * 3 : 0;
  if (carried) {
    limb(ctx, -6.4 * b, shY + 3, -7.5 * b, shY + 11, 3.2, suit);
    limb(ctx, 6.4 * b, shY + 3, 7.5 * b, shY + 11, 3.2, suit);
    drawCarried(ctx, carried, shY + 9, g.time);
    limb(ctx, -7.5 * b, shY + 11, -2.5, shY + 14, 3.2, suit);
    limb(ctx, 7.5 * b, shY + 11, 2.5, shY + 14, 3.2, suit);
  } else if (handsUp) {
    limb(ctx, -6.4 * b, shY + 3, -10 * b, shY - 9, 3.2, suit);
    limb(ctx, 6.4 * b, shY + 3, 10 * b, shY - 9, 3.2, suit);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(-10 * b, shY - 10, 2, 0, Math.PI * 2);
    ctx.arc(10 * b, shY - 10, 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const side = dir.x >= 0 ? -1 : 1;
    limb(ctx, 6.4 * b * side, shY + 3, 7.4 * b * side + armSwing * 0.4, hipY + 2, 3.2, suit);
    if (!armed) limb(ctx, -6.4 * b * side, shY + 3, -7.4 * b * side - armSwing * 0.4, hipY + 2, 3.2, suit);
  }
  if (!away) weaponArm();

  // head: skin, face, hair
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  if (!away) {
    ctx.fillStyle = "#1a1c1e";
    const ex = dir.x * 2.2;
    ctx.fillRect(ex - 2.6, headY - 0.4, 1.5, 1.6);
    ctx.fillRect(ex + 1.1, headY - 0.4, 1.5, 1.6);
    if (e.cyber.includes("kestrel_optic")) {
      ctx.fillStyle = "#ffd08a";
      ctx.fillRect(ex + 1.1, headY - 0.4, 1.5, 1.6);
    }
    if (e.stress > 70) {
      ctx.fillStyle = "rgba(20,10,10,0.7)";
      ctx.fillRect(ex - 1, headY + 2.4, 2, 1.2); // open mouth
    }
  }
  hairCap(ctx, e, headY, headR, away, dir.x);

  woundMarks(ctx, e, {
    head: [dir.x * 2, headY - 2],
    torso: [dir.x * 2, shY + 9],
    armL: [-7 * b, shY + 8],
    armR: [7 * b, shY + 8],
    legL: [-3.4 * b, hipY + 6],
    legR: [3.4 * b, hipY + 6],
  });
  return headY - headR;
}

// ─── Replika (Unit 07) ───────────────────────────────────────────────────────
function drawCarried(ctx: Ctx, v: Entity, y: number, t: number) {
  const rock = Math.sin(t * 1.4) * 0.8;
  ctx.save();
  ctx.translate(0, y + rock);
  limb(ctx, 4, 2, 13, 7, 3.6, tint(v.look.suit, -22)); // legs dangle
  limb(ctx, 6, 2, 15, 5, 3.6, tint(v.look.suit, -22));
  ctx.fillStyle = v.look.suit;
  rrect(ctx, -9, -4, 17, 8, 4);
  ctx.fill();
  ctx.fillStyle = v.look.trim;
  ctx.fillRect(-8, -4, 2, 8);
  ctx.fillStyle = v.look.skin;
  ctx.beginPath();
  ctx.arc(-12, -2, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = v.look.hairStyle === "cap" ? tint(v.look.suit, 18) : v.look.hair;
  ctx.beginPath();
  ctx.arc(-12.6, -3, 4.8, Math.PI * 0.9, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawReplikaStanding(ctx: Ctx, e: Entity, g: Game): number {
  const s = e.look.height;
  const dir = worldDirToIso(e.facing);
  const away = dir.y < -0.2;
  const flash = e.hitFlashT > 0;
  const suit = flash ? "#efe6d4" : "#141216";
  const bone = flash ? "#fff" : "#e2dacb";
  const boneDk = flash ? "#eee" : "#bdb4a3";
  const soothing = e.gesture > 0;
  const carried = g.entities.find((x) => x.draggedBy === e.id && !x.ejected);
  const moving = e.state !== "idle" && !soothing;
  const stride = moving ? Math.sin(e.animT) * 4.5 : 0;
  const kneel = soothing ? 9 : 0; // kneels to meet them at eye level
  const sway = Math.sin(g.time * 0.9) * 0.9;
  const hipY = -15 * s + kneel;
  const shY = -31 * s + kneel + (moving ? Math.abs(Math.sin(e.animT)) * 1.2 : sway * 0.4);
  const headR = 5.2 * s * 0.82;
  const headY = shY - headR - 2.5;

  // long legs, bone knee plates, heeled boots
  const kx = soothing ? 5 : 0;
  limb(ctx, -3, hipY, -3.6 + stride * dir.x * 0.6 - kx, -2, 4, suit);
  limb(ctx, 3, hipY, 3.6 - stride * dir.x * 0.6 + kx, -2, 4, suit);
  ctx.fillStyle = bone;
  ctx.fillRect(-5.6 + stride * dir.x * 0.3 - kx * 0.5, hipY * 0.5 - 2, 4, 4.5);
  ctx.fillRect(1.6 - stride * dir.x * 0.3 + kx * 0.5, hipY * 0.5 - 2, 4, 4.5);
  ctx.fillStyle = "#0b0a0c";
  ctx.beginPath();
  ctx.ellipse(-3.6 + stride * dir.x * 0.6 - kx + dir.x, -0.5, 3.4, 2, 0, 0, Math.PI * 2);
  ctx.ellipse(3.6 - stride * dir.x * 0.6 + kx + dir.x, -0.5, 3.4, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // waist + flared hip plates (armoured skirt silhouette)
  ctx.fillStyle = suit;
  rrect(ctx, -5, shY + 9, 10, hipY - shY - 6, 3);
  ctx.fill();
  ctx.fillStyle = bone;
  ctx.beginPath();
  ctx.moveTo(-4.5, hipY - 4);
  ctx.lineTo(-10.5, hipY + 5);
  ctx.lineTo(-3, hipY + 4);
  ctx.closePath();
  ctx.moveTo(4.5, hipY - 4);
  ctx.lineTo(10.5, hipY + 5);
  ctx.lineTo(3, hipY + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = flash ? "#fff" : "#c84b44";
  ctx.fillRect(-5, hipY - 5, 10, 1.6); // red waist band

  // chest plate + shoulders
  ctx.fillStyle = bone;
  rrect(ctx, -7.5, shY, 15, 11, 4);
  ctx.fill();
  ctx.fillStyle = boneDk;
  ctx.fillRect(-0.6, shY + 2, 1.2, 8);
  if (away) {
    ctx.fillStyle = "#c84b44";
    ctx.fillRect(-3, shY + 3, 6, 1.4); // dorsal ID bar
  }
  ctx.fillStyle = bone;
  ctx.beginPath();
  ctx.ellipse(-8.5, shY + 2, 3.4, 2.6, 0, 0, Math.PI * 2);
  ctx.ellipse(8.5, shY + 2, 3.4, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // arms: cradling, open (soothe), striking, or long and loose
  const hand = (hx: number, hy: number) => {
    ctx.fillStyle = "#0e0c10";
    ctx.beginPath();
    ctx.arc(hx, hy, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0e0c10";
    ctx.lineWidth = 1;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(hx + i, hy);
      ctx.lineTo(hx + i * 1.8 + dir.x * 2, hy + 4.5);
      ctx.stroke();
    }
  };
  if (carried) {
    limb(ctx, -8.5, shY + 3, -9, shY + 15, 3, suit);
    limb(ctx, 8.5, shY + 3, 9, shY + 15, 3, suit);
    drawCarried(ctx, carried, shY + 14, g.time);
    limb(ctx, -9, shY + 15, -3, shY + 19, 3, suit); // forearms under the body
    limb(ctx, 9, shY + 15, 4, shY + 19, 3, suit);
  } else if (soothing) {
    limb(ctx, -8.5, shY + 3, -17, shY + 9, 3, suit);
    limb(ctx, 8.5, shY + 3, 17, shY + 9, 3, suit);
    hand(-17, shY + 9);
    hand(17, shY + 9);
  } else if (e.swingT > 0) {
    limb(ctx, 8.5 * Math.sign(dir.x || 1), shY + 3, dir.x * 18, shY + 4 + dir.y * 9, 3.2, suit);
    hand(dir.x * 18, shY + 4 + dir.y * 9);
    limb(ctx, -8.5 * Math.sign(dir.x || 1), shY + 3, -9.5 * Math.sign(dir.x || 1), hipY + 6, 3, suit);
  } else {
    const sw = moving ? Math.sin(e.animT + Math.PI) * 2.5 : sway;
    limb(ctx, -8.5, shY + 3, -10 - sw * 0.4, hipY + 7, 3, suit);
    limb(ctx, 8.5, shY + 3, 10 + sw * 0.4, hipY + 7, 3, suit);
    hand(-10 - sw * 0.4, hipY + 7);
    hand(10 + sw * 0.4, hipY + 7);
  }

  // head: porcelain face, blunt black bob, gentle downward tilt
  ctx.save();
  ctx.translate(0, headY);
  ctx.rotate((soothing || carried ? 0.16 : 0.05) * (dir.x >= 0 ? 1 : -1) + Math.sin(g.time * 0.7) * 0.03);
  limb(ctx, 0, headR, 0, headR + 3, 2.6, bone); // neck
  ctx.fillStyle = flash ? "#fff" : "#ece6dc";
  ctx.beginPath();
  ctx.ellipse(0, 0, headR, headR * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#15131a";
  if (away) {
    ctx.beginPath();
    ctx.ellipse(0, 0.5, headR + 1, headR * 1.2 + 1, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, -0.5, headR + 0.9, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-headR - 0.9, -1, 2.6, headR * 1.7); // bob sides
    ctx.fillRect(headR - 1.7, -1, 2.6, headR * 1.7);
    ctx.fillRect(-headR + 0.6, -headR * 0.72, headR * 2 - 1.2, 2.4); // blunt fringe
    const ex = dir.x * 1.6;
    const calm = soothing || !!carried;
    ctx.fillStyle = calm ? "#7ed6c8" : "#ff3e30";
    ctx.fillRect(ex - 2.5, 0.4, 1.7, calm ? 1 : 1.5);
    ctx.fillRect(ex + 0.9, 0.4, 1.7, calm ? 1 : 1.5);
    ctx.strokeStyle = "rgba(120,60,60,0.55)"; // the smallest smile
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(ex, 2.6, 1.4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
  return headY - headR * 1.3;
}

// ─── prone bodies (shared) ───────────────────────────────────────────────────
function drawProne(ctx: Ctx, e: Entity, g: Game) {
  const isThreat = e.faction === "threat";
  const k = isThreat ? 1.35 : e.look.height;
  const flash = e.hitFlashT > 0;
  const suit = flash ? "#efe6d4" : isThreat ? "#141216" : e.dead ? tint(e.look.suit, -14) : e.look.suit;
  ctx.save();
  ctx.rotate(0.42);
  if (e.dead) {
    ctx.fillStyle = "rgba(105,20,18,0.62)";
    ctx.beginPath();
    ctx.ellipse(2, 1, 22 * k, 9 * k, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  limb(ctx, 6 * k, -3, 19 * k, -6, 4.2, tint(e.look.suit, -22));
  limb(ctx, 6 * k, -1, 18 * k, 2, 4.2, tint(e.look.suit, -22));
  limb(ctx, -4 * k, -6, -9 * k, 3, 3.2, suit);
  ctx.fillStyle = suit;
  rrect(ctx, -9 * k, -8, 17 * k, 9, 4);
  ctx.fill();
  ctx.fillStyle = isThreat ? "#e2dacb" : e.look.trim;
  ctx.fillRect(-8 * k, -8, isThreat ? 8 * k : 2, 9);
  ctx.fillStyle = e.dead ? tint(e.look.skin, -40) : e.look.skin;
  ctx.beginPath();
  ctx.arc(-13 * k, -5, 5 * k * 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = e.look.hairStyle === "cap" && !isThreat ? tint(e.look.suit, 18) : e.look.hair;
  ctx.beginPath();
  ctx.arc(-13.6 * k, -6, 5.2 * k * 0.9, Math.PI * 0.85, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();
  if (e.restrained) {
    ctx.strokeStyle = "#e8c98a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-7 * k, 3, 3.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  const sleeping = (e.tuckedT > 0 || (e.state === "rest" && !e.goal)) && !e.dead;
  if (sleeping) {
    ctx.fillStyle = e.tuckedT > 0 ? "rgba(200,206,214,0.58)" : "rgba(150,164,176,0.42)"; // blanket
    rrect(ctx, -7 * k, -9, 24 * k, 12, 4);
    ctx.fill();
  }
  woundMarks(ctx, e, { torso: [0, -4], armL: [-6 * k, 0], legL: [12 * k, -4], legR: [12 * k, 1], head: [-13 * k, -6] });
  ctx.restore();
  if (e.dead && e.cyber.length > 0) {
    ctx.fillStyle = "#c9a6e0";
    ctx.globalAlpha = 0.55 + Math.sin(g.time * 4) * 0.3;
    ctx.fillRect(-2, -18, 4, 4);
    ctx.globalAlpha = 1;
  }
  if (sleeping) {
    ctx.font = '8px "IBM Plex Mono", monospace';
    ctx.fillStyle = "#8fb6b0";
    ctx.textAlign = "center";
    ctx.fillText("z z", 8, -16 - Math.sin(g.time * 2) * 2);
  }
}

function drawLabel(ctx: Ctx, e: Entity, x: number, y: number, g: Game) {
  const isThreat = e.faction === "threat";
  ctx.save();
  ctx.font = '8.5px "IBM Plex Mono", monospace';
  ctx.textAlign = "center";
  const label = e.id === g.playerId ? "YOU" : e.dead ? `${e.callsign} †` : e.callsign;
  const w = Math.max(46, ctx.measureText(label).width + 10);
  ctx.fillStyle = "rgba(4,8,10,0.72)";
  ctx.fillRect(x - w / 2, y - 9, w, 12);
  ctx.fillStyle = e.dead ? "#7a807d" : isThreat ? "#e08a7a" : "#c8d6d2";
  ctx.fillText(label, x, y);
  if (!e.dead) {
    const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(x - 18, y + 4, 36, 2.8);
    ctx.fillStyle = ratio > 0.55 ? "#7fbfa8" : ratio > 0.25 ? "#d6b46a" : "#c05a4a";
    ctx.fillRect(x - 18, y + 4, 36 * ratio, 2.8);
  }
  ctx.restore();
}

// ─── entry point ─────────────────────────────────────────────────────────────
export function drawEntityModel(ctx: Ctx, e: Entity, x: number, y: number, g: Game, hovered: boolean) {
  // Any body carried in arms (Unit 07 or crew wife-carry) is drawn by the carrier.
  if (e.draggedBy) {
    const carrier = g.entities.find((c) => c.id === e.draggedBy);
    if (carrier && (carrier.faction === "threat" || e.carried) && !carrier.downed && !carrier.dead) {
      return;
    }
  }
  const isThreat = e.faction === "threat";
  const resting = e.state === "rest" && !e.goal && !e.dead;
  const prone = e.downed || e.dead || e.unconscious || resting || e.prone || e.downT > 0;
  const dir = worldDirToIso(e.facing);

  if (e.swingT > 0 && e.swingPending) {
    const prog = 1 - e.swingT / Math.max(0.05, e.swingMax);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = isThreat ? `rgba(215,72,62,${0.16 + prog * 0.28})` : `rgba(232,201,138,${0.14 + prog * 0.24})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, isThreat ? 44 : 34, dir.isoAngle - 0.85, dir.isoAngle + 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);
  if (isThreat && !e.dead) {
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    halo.addColorStop(0, e.gesture > 0 ? "rgba(126,214,200,0.22)" : "rgba(200,55,48,0.2)");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.ellipse(0, 2, 34, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(0,0,0,0.48)";
  ctx.beginPath();
  ctx.ellipse(0, 2, (prone ? 20 : 14) * (isThreat ? 1.25 : 1), (prone ? 8 : 6.5) * (isThreat ? 1.2 : 1), 0, 0, Math.PI * 2);
  ctx.fill();

  const inVent = !prone && onVentTile(e.pos);
  let top = -22;
  if (prone) {
    drawProne(ctx, e, g);
  } else {
    ctx.save();
    if (inVent) {
      // Crouch low and dim slightly while squeezing through a crawlspace vent.
      ctx.globalAlpha = 0.72;
      ctx.scale(1, 0.74);
    }
    top = isThreat ? drawReplikaStanding(ctx, e, g) : drawCrewStanding(ctx, e, g);
    if (inVent) top *= 0.74;
    ctx.restore();
  }

  if (!prone) {
    const pips: string[] = [];
    if (e.bleed > 30) pips.push("BLEED");
    if (e.stress > 70) pips.push("PANIC");
    if (e.sync >= 65) pips.push("SYNC");
    if (e.state === "comply") pips.push("COMPLY");
    else if (e.gesture > 0) pips.push(isThreat ? "SOOTHING" : "STAND DOWN");
    if (pips.length) {
      ctx.font = '8px "IBM Plex Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = e.state === "comply" || (isThreat && e.gesture > 0) ? "#9fe0d4" : "#e8b48a";
      ctx.fillText(pips.join(" · "), 0, top - 5);
    }
    if (e.grabbedBy) {
      const inWindow = e.struggle >= 80;
      ctx.fillStyle = "rgba(0,0,0,0.82)";
      ctx.fillRect(-20, top - 18, 40, 4.5);
      ctx.fillStyle = inWindow ? "#e8fff9" : "#8fd6c0";
      ctx.fillRect(-20, top - 18, 40 * Math.min(1, e.struggle / 100), 4.5);
      // Perfect Break timing marker at 80%
      ctx.fillStyle = inWindow ? "#ffd08a" : "rgba(255,208,138,0.65)";
      ctx.fillRect(12, top - 19.5, 1.5, 7.5);
      if (inWindow && e.id === g.playerId) {
        ctx.font = 'bold 7.5px "IBM Plex Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffd08a";
        ctx.fillText("HEAVE [SPC]", 0, top - 22);
      }
      if (e.choke > 2) {
        ctx.fillStyle = "rgba(0,0,0,0.78)";
        ctx.fillRect(-20, top - 13, 40, 3);
        ctx.fillStyle = "#e06a5a";
        ctx.fillRect(-20, top - 13, 40 * (e.choke / 100), 3);
      }
    }
    if (e.workT > 0) {
      const prog = e.id === g.playerId ? 1 - e.workT / Math.max(0.2, e.workMax) : (e.workT % 2.5) / 2.5;
      ctx.strokeStyle = "#7ed6c8";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, top / 2, 22, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      ctx.stroke();
    }
    if (e.id === g.playerId) {
      const col = isThreat ? "rgba(224,106,90,0.9)" : "rgba(126,214,200,0.9)";
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 2, 19 * (isThreat ? 1.2 : 1), 9 * (isThreat ? 1.2 : 1), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, top - 9);
      ctx.lineTo(-4, top - 15);
      ctx.lineTo(4, top - 15);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (hovered) {
    ctx.strokeStyle = "rgba(255,255,255,0.78)";
    ctx.lineWidth = 1.2;
    if (prone) ctx.strokeRect(-24, -20, 48, 28);
    else ctx.strokeRect(-20, top - 3, 40, -top + 8);
  }
  ctx.restore();
  drawLabel(ctx, e, x, y + (prone ? -26 : top - 30), g);
}
