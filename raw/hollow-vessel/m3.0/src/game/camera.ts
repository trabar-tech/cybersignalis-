// ─── HOLLOW VESSEL · camera abstraction & experimental FP visor ──────────────
// Implements [[01_Engine_&_Camera]] — isolates world↔screen projection so the
// isometric 2.5D anchor and experimental First-Person visor share zero gameplay code.

import { AIRLOCK_DOOR, barricadeKey, isWallTile, propAt, roomAt } from "./ship";
import type { Barricade, CameraMode, Entity, Game, ShipMap, Vec } from "./types";

export const TILE_W = 64;
export const TILE_H = 32;
export const WALL_H = 32;

export interface GameCamera {
  mode: CameraMode;
  w: number;
  h: number;
  camX: number;
  camY: number;
  zoom: number;
  project(world: Vec): { x: number; y: number };
  unproject(sx: number, sy: number): Vec;
}

export function worldToScreen(x: number, y: number, zoom = 1) {
  return {
    sx: (x - y) * (TILE_W / 2) * zoom,
    sy: (x + y) * (TILE_H / 2) * zoom,
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  camX: number,
  camY: number,
  zoom = 1
): Vec {
  const x = (sx - camX) / zoom;
  const y = (sy - camY) / zoom;
  return { x: x / TILE_W + y / TILE_H, y: y / TILE_H - x / TILE_W };
}

/** Projects a unit world-space angle onto normalized isometric screen-space direction. */
export function worldDirToIso(angle: number): { x: number; y: number; isoAngle: number } {
  const wx = Math.cos(angle);
  const wy = Math.sin(angle);
  const ix = wx - wy;
  const iy = (wx + wy) * 0.5;
  const len = Math.hypot(ix, iy) || 1;
  return { x: ix / len, y: iy / len, isoAngle: Math.atan2(iy, ix) };
}

export function createIsoCamera(
  focusPos: Vec,
  w: number,
  h: number,
  zoom = 1,
  camX?: number,
  camY?: number,
  mode: CameraMode = "iso"
): GameCamera {
  const target = worldToScreen(focusPos.x, focusPos.y, zoom);
  const cx = camX ?? w / 2 - target.sx;
  const cy = camY ?? h / 2 - target.sy - 20;
  return {
    mode,
    w,
    h,
    camX: cx,
    camY: cy,
    zoom,
    project(world: Vec) {
      const s = worldToScreen(world.x, world.y, zoom);
      return { x: s.sx + cx, y: s.sy + cy };
    },
    unproject(sx: number, sy: number) {
      return screenToWorld(sx, sy, cx, cy, zoom);
    },
  };
}

interface RayHit {
  dist: number;
  kind: "wall" | "barricade" | "prop" | "sealed";
  side: 0 | 1;
  room: string;
  u: number;
}

function castVisorRay(
  map: ShipMap,
  barricades: Record<string, Barricade>,
  origin: Vec,
  angle: number,
  maxDist: number,
  airlockSealed: boolean
): RayHit {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const step = 0.055;
  let prevX = Math.floor(origin.x);
  let prevY = Math.floor(origin.y);
  for (let d = step; d <= maxDist; d += step) {
    const wx = origin.x + cos * d;
    const wy = origin.y + sin * d;
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    if (tx === prevX && ty === prevY) continue;
    const side: 0 | 1 = tx !== prevX ? 0 : 1;
    const u = side === 0 ? wy - ty : wx - tx;
    prevX = tx;
    prevY = ty;
    if (isWallTile(map, tx, ty)) {
      return { dist: d, kind: "wall", side, room: roomAt(wx - cos * step, wy - sin * step), u };
    }
    if (airlockSealed && tx === AIRLOCK_DOOR.x && ty === AIRLOCK_DOOR.y) {
      return { dist: d, kind: "sealed", side, room: "airlock", u };
    }
    const b = barricades[barricadeKey(tx, ty)];
    if (b && b.hp > 0) {
      return { dist: d, kind: "barricade", side, room: roomAt(tx, ty), u };
    }
    const pr = propAt(tx, ty);
    if (pr && pr.tall) {
      return { dist: d, kind: "prop", side, room: pr.room, u };
    }
  }
  return { dist: maxDist, kind: "wall", side: 0, room: "corridor", u: 0.5 };
}

/** Experimental First-Person 2.5D raycasted visor (architectural seam proof). */
export function renderFirstPersonVisor(
  ctx: CanvasRenderingContext2D,
  g: Game,
  player: Entity,
  w: number,
  h: number
) {
  const fov = player.faction === "threat" ? 1.32 : 1.14;
  const maxDist = player.faction === "threat" ? 12.5 : 10;
  const bob = player.downed ? 28 : Math.sin(player.animT * 1.4) * 4.5;
  const shake = g.cameraShake > 0 ? (Math.random() - 0.5) * g.cameraShake * 14 : 0;
  const horizon = h * 0.5 + bob + shake;

  ctx.save();
  const lowIntegrity = g.ship.integrity < 50;
  const alarmPulse = lowIntegrity ? Math.max(0, Math.sin(g.time * 4)) * 0.18 : 0;

  const ceil = ctx.createLinearGradient(0, 0, 0, horizon);
  ceil.addColorStop(0, lowIntegrity ? "#240b0b" : "#04080a");
  ceil.addColorStop(1, "#0d161a");
  ctx.fillStyle = ceil;
  ctx.fillRect(0, 0, w, horizon);

  const floor = ctx.createLinearGradient(0, horizon, 0, h);
  floor.addColorStop(0, "#091013");
  floor.addColorStop(1, "#1a262a");
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, w, h - horizon);

  const cols = 128;
  const colW = Math.ceil(w / cols) + 1;
  const zBuffer = new Float32Array(cols);

  for (let i = 0; i < cols; i++) {
    const camNorm = (i / (cols - 1)) * 2 - 1;
    const rayAngle = player.facing + camNorm * (fov / 2);
    const hit = castVisorRay(g.map, g.barricades, player.pos, rayAngle, maxDist, g.airlockSealed);
    const perp = Math.max(0.16, hit.dist * Math.cos(rayAngle - player.facing));
    zBuffer[i] = perp;
    const lineH = Math.min(h * 1.45, (h * 0.82) / perp);
    const fog = Math.max(0.06, 1 - perp / maxDist);
    const rib = hit.u < 0.08 || hit.u > 0.92 ? 0.65 : 1;
    const shade = fog * (hit.side === 1 ? 0.76 : 1) * rib;

    let r = 38;
    let gr = 54;
    let b = 58;
    if (hit.kind === "barricade") {
      r = 142;
      gr = 100;
      b = 50;
    } else if (hit.kind === "sealed") {
      r = 175;
      gr = 68;
      b = 52;
    } else if (hit.kind === "prop") {
      r = 52;
      gr = 96;
      b = 92;
    } else if (hit.room === "airlock") {
      r = 82;
      gr = 36;
      b = 34;
    } else if (hit.room === "engineering") {
      r = 62;
      gr = 50;
      b = 36;
    } else if (hit.room === "medbay") {
      r = 40;
      gr = 68;
      b = 62;
    } else if (hit.room === "bridge") {
      r = 38;
      gr = 62;
      b = 74;
    }
    r = Math.min(255, Math.round(r * shade + alarmPulse * 95));
    gr = Math.round(gr * shade);
    b = Math.round(b * shade);

    const x = Math.floor((i / cols) * w);
    const y0 = horizon - lineH / 2;
    ctx.fillStyle = `rgb(${r},${gr},${b})`;
    ctx.fillRect(x, y0, colW, lineH);

    // Horizontal SIGNALIS bulkhead accent band
    if (hit.kind === "wall" && fog > 0.18) {
      ctx.fillStyle = `rgba(126,214,200,${fog * 0.12})`;
      ctx.fillRect(x, y0 + lineH * 0.28, colW, Math.max(1, lineH * 0.03));
      ctx.fillStyle = `rgba(0,0,0,${fog * 0.35})`;
      ctx.fillRect(x, y0 + lineH * 0.88, colW, Math.max(2, lineH * 0.12));
    }
  }

  // Billboarded entities (including corpses)
  const sprites = g.entities
    .filter((e) => e.id !== player.id && !e.ejected)
    .map((e) => {
      const dx = e.pos.x - player.pos.x;
      const dy = e.pos.y - player.pos.y;
      const d = Math.hypot(dx, dy);
      let rel = Math.atan2(dy, dx) - player.facing;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      return { e, d, rel };
    })
    .filter((s) => s.d < maxDist && Math.abs(s.rel) < fov * 0.68)
    .sort((a, b) => b.d - a.d);

  for (const { e, d, rel } of sprites) {
    const screenX = (0.5 + rel / fov) * w;
    const colIdx = Math.max(0, Math.min(cols - 1, Math.floor((screenX / w) * cols)));
    if (d > zBuffer[colIdx] + 0.35) continue;

    const isThreat = e.faction === "threat";
    const scale = isThreat ? 1.42 : 1;
    const spH = Math.min(h * 0.96, ((h * 0.64) / Math.max(0.28, d)) * scale);
    const spW = spH * (e.downed || e.dead ? 0.9 : 0.36);
    const baseY = horizon + (h * 0.36) / Math.max(0.32, d);
    const fog = Math.max(0.16, 1 - d / maxDist);

    ctx.save();
    ctx.globalAlpha = fog;
    if (e.downed || e.dead || e.unconscious) {
      ctx.fillStyle = isThreat ? "#3a1e1e" : e.dead ? "#262c2e" : "#2f3c3e";
      ctx.fillRect(screenX - spW / 2, baseY - spH * 0.2, spW, spH * 0.2);
    } else {
      ctx.fillStyle = e.hitFlashT > 0 ? "#e6d8c0" : isThreat ? "#1d1010" : "#2b3a3d";
      ctx.fillRect(screenX - spW / 2, baseY - spH * 0.82, spW, spH * 0.82);
      ctx.fillStyle = isThreat ? "#ded6c6" : "#b8a88c";
      ctx.beginPath();
      ctx.arc(screenX, baseY - spH * 0.9, spW * 0.28, 0, Math.PI * 2);
      ctx.fill();
      if (isThreat) {
        ctx.fillStyle = e.gesture > 0 ? "#7ed6c8" : "#ff3e30";
        ctx.fillRect(screenX - spW * 0.14, baseY - spH * 0.92, spW * 0.09, 3);
        ctx.fillRect(screenX + spW * 0.05, baseY - spH * 0.92, spW * 0.09, 3);
      }
    }
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.fillStyle = isThreat ? "#e08a7a" : "#b9d6d0";
    ctx.textAlign = "center";
    ctx.fillText(
      e.dead ? `${e.callsign} [†]` : `${e.callsign} · ${d.toFixed(1)}m`,
      screenX,
      baseY - spH - 8
    );
    ctx.restore();
  }

  // Muzzle flash
  if (player.muzzleT > 0) {
    ctx.fillStyle = `rgba(255,220,150,${player.muzzleT * 3})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Diegetic viewmodel
  const swayX = Math.sin(g.time * 2.2) * (3 + player.stress * 0.12);
  const swayY = Math.cos(g.time * 4.4) * (2 + player.fatigue * 0.08);
  ctx.save();
  ctx.translate(w * 0.72 + swayX, h - 18 + swayY - (player.swingT > 0 ? 42 : 0));
  if (player.faction === "threat") {
    ctx.strokeStyle = "#4b1f1d";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-40, 20);
    ctx.lineTo(-10, -78);
    ctx.moveTo(0, 20);
    ctx.lineTo(18, -86);
    ctx.moveTo(36, 20);
    ctx.lineTo(44, -70);
    ctx.stroke();
  } else if (player.weapon === "pistol") {
    ctx.fillStyle = "#222c30";
    ctx.fillRect(-24, -66, 48, 72);
    ctx.fillStyle = "#39474c";
    ctx.fillRect(-18, -62, 36, 12);
    ctx.fillStyle = player.ammo > 0 ? "#7ed6c8" : "#c05a4a";
    ctx.fillRect(-4, -70, 8, 4);
  } else {
    ctx.fillStyle = "#4d595c";
    ctx.fillRect(-14, -84, 22, 90);
    ctx.fillStyle = "#7a8689";
    ctx.fillRect(-22, -92, 38, 12);
  }
  ctx.restore();

  // Center converging SIGNALIS reticle
  const spread = player.weapon === "pistol" ? 36 - player.focus * 28 : 20;
  ctx.save();
  ctx.translate(w / 2 + swayX * 0.35, h / 2 + swayY * 0.35);
  ctx.strokeStyle =
    player.faction === "threat"
      ? "rgba(210,90,80,0.85)"
      : player.focus > 0.8
        ? "rgba(126,214,200,0.95)"
        : "rgba(255,214,150,0.88)";
  ctx.lineWidth = 1.5;
  const br = 7;
  ctx.beginPath();
  ctx.moveTo(-spread, -spread + br);
  ctx.lineTo(-spread, -spread);
  ctx.lineTo(-spread + br, -spread);
  ctx.moveTo(spread - br, -spread);
  ctx.lineTo(spread, -spread);
  ctx.lineTo(spread, -spread + br);
  ctx.moveTo(spread, spread - br);
  ctx.lineTo(spread, spread);
  ctx.lineTo(spread - br, spread);
  ctx.moveTo(-spread + br, spread);
  ctx.lineTo(-spread, spread);
  ctx.lineTo(-spread, spread - br);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,214,150,0.9)";
  ctx.fillRect(-1.5, -1.5, 3, 3);
  ctx.restore();

  // Visor telemetry bezel & compass heading
  ctx.strokeStyle = "rgba(126,214,200,0.22)";
  ctx.lineWidth = 1;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  const deg = ((Math.round((player.facing * 180) / Math.PI) % 360) + 360) % 360;
  ctx.font = '10px "IBM Plex Mono", monospace';
  ctx.fillStyle = "rgba(126,214,200,0.78)";
  ctx.textAlign = "center";
  ctx.fillText(
    `OPTIC FEED // FP-EXP · HDG ${deg.toString().padStart(3, "0")}° · [TAB] ISO · MOUSE STEER`,
    w / 2,
    34
  );
  ctx.restore();
}
