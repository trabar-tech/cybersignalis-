import { useEffect, useMemo, useRef, useState } from "react";
import {
  CYBERWARE,
  LAUNCH_TIME,
  QUICK_CHAT,
  ROLE_INFO,
  SLOT_NAMES,
  STATE_LABEL,
  abortAirlock,
  canSee,
  contextPrompt,
  doAttack,
  doEject,
  doGesture,
  doGrab,
  doQuickChat,
  doRestrain,
  doSwapWeapon,
  doThrow,
  doThrowLure,
  encumbranceOf,
  formatTime,
  getPlayer,
  getThreat,
  hesitation,
  hesitationRung,
  installCyber,
  isHolding,
  pickExamineTarget,
  setChoke,
  setSpeed,
  toggleCameraMode,
  uninstallCyber,  useBandage,
  useNeuro,
  useStim,
} from "@/game/engine";
import { BODY_PARTS, PART_LABEL, partSeverity } from "@/game/person";
import { AIRLOCK_DOOR, DOORS, PROPS, ROOMS, SHIP_MAP, onVentTile, roomAt, roomName } from "@/game/ship";
import type { Entity, ExamineTarget, Game } from "@/game/types";

function Bar({
  label,
  value,
  max = 100,
  color,
  display,
}: {
  label: string;
  value: number;
  max?: number;
  color: string;
  display?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="mb-1">
      <div className="flex items-baseline justify-between">
        <span className="text-[8.5px] tracking-[0.16em] text-[#6f8b87]">{label}</span>
        <span className="text-[9.5px] font-medium tabular-nums" style={{ color }}>
          {display ?? Math.round(value)}
        </span>
      </div>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

function toneColor(tone: string) {
  switch (tone) {
    case "alert":
      return "#e08a7a";
    case "plea":
      return "#d6b46a";
    case "confused":
      return "#b98ad6";
    case "order":
      return "#8fd6c0";
    case "threat":
      return "#c84b44";
    case "system":
      return "#7f9a96";
    default:
      return "#a9c4bf";
  }
}

// ─── top telemetry bar ───────────────────────────────────────────────────────
export function TopBar({
  game,
  muted,
  hudCollapsed,
  onTogglePause,
  onToggleMute,
  onToggleHud,
  onVault,
  onMenu,
}: {
  game: Game;
  muted: boolean;
  hudCollapsed: boolean;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleHud: () => void;
  onVault: () => void;
  onMenu: () => void;
}) {
  const p = getPlayer(game);
  const speeds = [1, 2, 4];
  const hullLow = game.ship.integrity < 50;
  const o2Low = game.ship.o2Level < 45;
  return (
    <div className="pointer-events-auto flex h-10 shrink-0 items-center justify-between border-b border-[var(--line)] bg-[#060b0d]/95 px-3">
      <div className="flex min-w-0 items-center gap-2">
        <span className="font-display text-[17px] font-semibold tracking-[0.26em] text-[#e2dcd0]">
          HOLLOW VESSEL
        </span>
        <span className="chip hidden border-[#c05a4a]/40 text-[#e08a7a] md:inline">
          {p?.faction === "threat" ? "LSTR-07" : ROLE_INFO[p?.role ?? "engineer"].name}
        </span>
        <span
          className={`chip hidden lg:inline ${
            hullLow ? "border-[#c05a4a]/70 text-[#e08a7a] blink" : "border-white/10 text-[#7f9a96]"
          }`}
        >
          HULL {game.ship.integrity}%
        </span>
        <span
          className={`chip hidden lg:inline ${
            o2Low ? "border-[#c05a4a]/70 text-[#e08a7a] blink" : "border-white/10 text-[#7f9a96]"
          }`}
        >
          O₂ {game.ship.o2Level}%
        </span>
        <span
          className={`chip hidden lg:inline ${
            game.ship.comms.hp <= 20
              ? "border-[#c05a4a]/70 text-[#e08a7a] blink"
              : game.ship.comms.hp <= 60
                ? "border-[#d6a44a]/60 text-[#e8c98a]"
                : "border-white/10 text-[#7f9a96]"
          }`}
          title="Comms relay mast — gates crew radio range"
        >
          COMMS {Math.round(game.ship.comms.hp)}%
        </span>
        <span className="hidden text-[9px] tracking-[0.14em] text-[#5f7a78] xl:inline">
          {roomName(roomAt(p?.pos.x ?? 0, p?.pos.y ?? 0))}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <span className="mr-1 font-mono text-[11px] tabular-nums text-[#8fb6b0]">
          {formatTime(game.time)}
        </span>
        <button
          onClick={() => toggleCameraMode(game)}
          className={`btn hidden px-2 py-1 md:block ${
            game.cameraMode === "fp" ? "border-[#d6a44a]/70 text-[#e8c98a]" : ""
          }`}
          title="Toggle Isometric / Experimental First-Person Visor (Tab)"
        >
          {game.cameraMode === "fp" ? "FP-EXP" : "ISO"}
        </button>
        {speeds.map((s) => (
          <button
            key={s}
            onClick={() => setSpeed(game, s)}
            className={`btn px-2 py-1 ${
              game.speed === s && !game.paused
                ? "border-[#7ed6c8]/70 bg-[#7ed6c8]/15 text-[#d8f5ee]"
                : ""
            }`}
          >
            {s}×
          </button>
        ))}
        <button
          onClick={onTogglePause}
          className={`btn px-2 py-1 ${game.paused ? "border-[#d6a44a]/80 bg-[#d6a44a]/15 text-[#e8c98a]" : ""}`}
          title="Tactical Pause (P)"
        >
          {game.paused ? "▶" : "❚❚"}
        </button>
        <button
          onClick={onToggleMute}
          className={`btn hidden px-2 py-1 sm:block ${muted ? "text-[#5f7a78]" : ""}`}
          title="Toggle Audio (M)"
        >
          {muted ? "MUTE" : "SFX"}
        </button>
        <button
          onClick={onToggleHud}
          className="btn hidden px-2 py-1 md:block"
          title="Collapse / Expand Telemetry Rails (C)"
        >
          {hudCollapsed ? "HUD +" : "HUD −"}
        </button>
        <button onClick={onVault} className="btn hidden px-2 py-1 sm:block">
          VAULT
        </button>
        <button onClick={onMenu} className="btn px-2 py-1">
          MENU
        </button>
      </div>
    </div>
  );
}

// ─── vitals & PZ-style moodle pills ──────────────────────────────────────────
export function VitalsPanel({ game }: { game: Game }) {
  const p = getPlayer(game);
  if (!p) return null;
  const role = ROLE_INFO[p.role];
  const drift = p.sync >= 45 ? Math.round(Math.sin(game.time * 13) * 2.5) : 0;
  const load = encumbranceOf(game, p);
  const hpColor = p.hp > 60 ? "#7fbfa8" : p.hp > 25 ? "#d6b46a" : "#c05a4a";
  const syncColor = p.sync >= 85 ? "#c05a4a" : p.sync >= 65 ? "#b98ad6" : p.sync >= 45 ? "#d6b46a" : "#7f9a96";
  const surgTable = PROPS.find((pr) => pr.id === "surgery");
  const nearSurgery =
    !!surgTable && Math.hypot(surgTable.x + 0.5 - p.pos.x, surgTable.y + 0.5 - p.pos.y) <= 2.8;

  // Active PZ-style moodles
  const moodles: { label: string; color: string; pulse?: boolean }[] = [];
  if (p.bleed > 12) moodles.push({ label: p.bleed > 40 ? "HEMORRHAGE" : "BLEEDING", color: "#e06a5a", pulse: p.bleed > 40 });
  if (p.stress > 55) moodles.push({ label: p.stress > 75 ? "PANIC" : "ANXIOUS", color: "#c9a6e0" });
  if (p.o2 < 50) moodles.push({ label: "HYPOXIA", color: "#6ec2d6", pulse: p.o2 < 25 });
  if (p.fatigue > 55) moodles.push({ label: "EXHAUSTED", color: "#d6b46a" });  if (onVentTile(p.pos)) moodles.push({ label: "IN VENT", color: "#7ed6c8" });
  if (p.state === "rest") moodles.push({ label: "OFF WATCH", color: "#b7a6d6" });
  if (load >= 11.5) moodles.push({ label: "OVERLOAD", color: "#e08a7a" });
  else if (load > 6) moodles.push({ label: "HEAVY", color: "#d6b46a" });
  if (p.sync >= 85) moodles.push({ label: "BERSERK", color: "#e06a5a", pulse: true });
  else if (p.sync >= 65) moodles.push({ label: "PSYCHOSIS", color: "#b98ad6" });
  else if (p.sync >= 45) moodles.push({ label: "DRIFT", color: "#d6b46a" });

  const inv: { label: string; n: number; onClick?: () => void }[] = [
    { label: "AMMO", n: p.ammo },
    { label: "BAND", n: p.inventory.bandages, onClick: () => useBandage(game) },
    { label: "TIES", n: p.inventory.ties },
    { label: "SCRAP", n: p.inventory.scrap, onClick: () => doThrowLure(game) },
    { label: "STIM", n: p.inventory.stims, onClick: () => useStim(game) },
  ];

  return (
    <div className="panel rise p-2.5">
      <div className="mb-1.5 flex items-center justify-between border-b border-[var(--line)] pb-1">
        <span className="text-[8.5px] tracking-[0.22em] text-[#7f9a96]">
          {p.faction === "threat" ? "CHASSIS" : "VITALS"}
        </span>
        <span className="text-[8.5px] tracking-wider" style={{ color: role.color }}>
          {role.code}
        </span>
      </div>

      <div className="mb-1.5 flex items-center justify-between gap-1">
        <span className="truncate text-[11px] font-semibold tracking-[0.1em] text-[#e2dcd0]">
          {p.name}
        </span>
        {p.secondaryWeapon !== "none" ? (
          <button
            onClick={() => doSwapWeapon(game)}
            className="chip border-[#7ed6c8]/30 text-[#8fd6c0] hover:bg-[#7ed6c8]/15 cursor-pointer"
            title="Swap weapon (X)"
          >
            {p.weapon} ⇄
          </button>
        ) : (
          <span className="text-[8px] tracking-widest text-[#5f7a78]">
            {p.weapon.toUpperCase()}
          </span>
        )}
      </div>

      {moodles.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {moodles.map((m) => (
            <span
              key={m.label}
              className={`chip text-[7.5px] ${m.pulse ? "blink" : ""}`}
              style={{ borderColor: `${m.color}66`, color: m.color, background: `${m.color}14` }}
            >
              {m.label}
            </span>
          ))}
        </div>
      )}

      <BodyDoll e={p} />

      <Bar
        label="HP"
        value={Math.max(0, p.hp + drift)}
        max={p.maxHp}
        color={hpColor}
        display={`${Math.max(0, Math.round(p.hp + drift))}/${p.maxHp}`}
      />
      {p.bleed > 0.5 && (
        <Bar label="BLEED" value={Math.max(0, p.bleed + drift)} color="#c05a4a" />
      )}
      {p.faction === "crew" && (
        <Bar
          label="STRESS"
          value={Math.max(0, p.stress - drift)}
          color={p.stress > 65 ? "#b98ad6" : "#8a7aa0"}
        />
      )}
      <Bar label="O₂" value={p.o2} color={p.o2 < 35 ? "#c05a4a" : "#6fa8b8"} />
      <Bar label="FATIGUE" value={p.fatigue} color={p.fatigue > 65 ? "#c05a4a" : "#8a8a6a"} />
      <Bar label="STAMINA" value={p.stamina} color="#7fbfa8" />
      <Bar
        label="LOAD"
        value={load}
        max={12}
        color={load >= 11.5 ? "#c05a4a" : load > 6 ? "#d6b46a" : "#6f8b87"}
        display={`${load.toFixed(1)} kg`}
      />

      {p.faction === "crew" && (
        <>
          <div className="mt-1.5 border-t border-[var(--line)] pt-1.5">
            <Bar
              label="SYNC DRIFT"
              value={p.sync}
              color={syncColor}
              display={`${Math.round(p.sync)}%`}
            />
          </div>

          {(p.cyber.length > 0 || p.looseCyber.length > 0) && (
            <div className="mt-1.5 border-t border-[var(--line)] pt-1.5">
              <div className="mb-1 text-[8px] tracking-[0.2em] text-[#6f8b87]">CYBERWARE</div>
              {p.cyber.map((c) => (
                <div key={c} className="mb-1 flex items-center justify-between gap-1">
                  <div className="min-w-0">
                    <div className="truncate text-[9.5px] text-[#c8d6d2]">{CYBERWARE[c].name}</div>
                    <div className="text-[7.5px] tracking-wider text-[#5f7a78]">
                      {SLOT_NAMES[CYBERWARE[c].slot]} · +{CYBERWARE[c].sync} SYNC
                    </div>
                  </div>
                  <button
                    className="btn px-1.5 py-0.5 text-[8px]"
                    onClick={() => uninstallCyber(game, c)}
                    title="Unmount to pouch"
                  >
                    ✕
                  </button>
                </div>
              ))}
              {p.looseCyber.map((c, idx) => (
                <div
                  key={`${c}-${idx}`}
                  className="mb-1 flex items-center justify-between gap-1 border border-dashed border-[#b98ad6]/35 px-1.5 py-1"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[8.5px] text-[#c9a6e0]">
                      POUCH: {CYBERWARE[c].short}
                    </div>
                    <div className="text-[7px] text-[#5f7a78]">
                      {nearSurgery ? "TABLE READY" : "MEDBAY SURGERY"}
                    </div>
                  </div>
                  <button
                    className="btn btn-amber px-1.5 py-0.5 text-[7.5px]"
                    disabled={!nearSurgery}
                    onClick={() => installCyber(game, c)}
                  >
                    SPLICE
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="mt-1.5 grid grid-cols-5 gap-0.5 border-t border-[var(--line)] pt-1.5">
        {inv.map((it) => (
          <button
            key={it.label}
            disabled={!it.onClick || it.n <= 0}
            onClick={it.onClick}
            className={`py-0.5 text-center transition-colors ${
              it.onClick && it.n > 0 ? "cursor-pointer hover:bg-white/5" : "cursor-default"
            }`}
          >
            <div className="text-[11px] font-semibold tabular-nums text-[#d8d2c2]">{it.n}</div>
            <div className="text-[6.5px] tracking-[0.08em] text-[#5f7a78]">{it.label}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── PZ-style body-part health doll ──────────────────────────────────────────
function BodyDoll({ e }: { e: Entity }) {
  const sev = partSeverity(e);
  const col = (p: keyof typeof sev) => {
    const s = sev[p];
    if (s.sev <= 0) return "#2c3a3c";
    if (s.bandaged) return "#cfc8b4";
    return s.sev > 55 ? "#c8443c" : s.sev > 25 ? "#d6814a" : "#d6b46a";
  };
  const hurt = BODY_PARTS.filter((p) => sev[p].sev > 0);
  return (
    <div className="mb-2 flex items-center gap-2 border border-[var(--line)] bg-black/25 px-2 py-1.5">
      <svg viewBox="0 0 34 56" className="h-[58px] w-[36px] shrink-0">
        <circle cx="17" cy="7" r="5.5" fill={col("head")} />
        <rect x="10" y="14" width="14" height="19" rx="3" fill={col("torso")} />
        <rect x="3.5" y="15" width="5" height="18" rx="2.5" fill={col("armL")} />
        <rect x="25.5" y="15" width="5" height="18" rx="2.5" fill={col("armR")} />
        <rect x="10.5" y="34.5" width="6" height="20" rx="2.8" fill={col("legL")} />
        <rect x="17.5" y="34.5" width="6" height="20" rx="2.8" fill={col("legR")} />
      </svg>
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 text-[7.5px] tracking-[0.2em] text-[#6f8b87]">BODY</div>
        {hurt.length === 0 ? (
          <div className="text-[9px] text-[#7fbfa8]">NO INJURIES</div>
        ) : (
          hurt.slice(0, 4).map((p) => (
            <div key={p} className="flex justify-between text-[8.5px] leading-tight">
              <span style={{ color: col(p) }}>{PART_LABEL[p]}</span>
              <span className="tabular-nums text-[#8fa8a4]">
                {sev[p].bandaged ? "DRESSED" : `${Math.round(sev[p].sev)}%`}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ─── memory-only deck plan ───────────────────────────────────────────────────
const TINTS: Record<string, string> = {
  bridge: "#1d323a",
  medbay: "#20342e",
  engineering: "#352c21",
  quarters: "#2c2738",
  cargo: "#342d23",
  airlock: "#3e2020",
  corridor: "#172226",
};

export function Minimap({ game }: { game: Game }) {
  const p = getPlayer(game);
  const staticMap = useMemo(
    () => (
      <g>
        {SHIP_MAP.rows.map((row, y) =>
          row.split("").map((ch, x) => {
            if (ch === "#") {
              return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#091012" />;
            }
            const room = ROOMS.find((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1);
            return (
              <rect
                key={`${x}-${y}`}
                x={x}
                y={y}
                width={1}
                height={1}
                fill={ch === "+" ? "#4d432c" : ch === "v" ? "#4a5a5c" : TINTS[room?.id ?? "corridor"] ?? "#172226"}
              />
            );
          })
        )}
        {ROOMS.map((r) => (
          <text
            key={r.id}
            x={(r.x0 + r.x1 + 1) / 2}
            y={(r.y0 + r.y1 + 1) / 2 + 0.55}
            textAnchor="middle"
            fontSize="1.6"
            fill={r.accent}
            opacity="0.45"
            fontFamily="IBM Plex Mono, monospace"
          >
            {r.code}
          </text>
        ))}
      </g>
    ),
    []
  );

  return (
    <div className="panel p-2">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[8.5px] tracking-[0.2em] text-[#7f9a96]">DECK PLAN</span>
        <span className="text-[7.5px] tracking-widest text-[#4f6663]">
          {Math.round(game.zoom * 100)}% · MEM
        </span>
      </div>
      <svg viewBox="0 0 30 20" className="w-full border border-[var(--line)] bg-[#060a0c]">
        {staticMap}
        {DOORS.map((d) =>
          game.airlockSealed && d.id === AIRLOCK_DOOR.id ? (
            <rect key={d.id} x={d.x} y={d.y} width={1} height={1} fill="#ff5a45" />
          ) : null
        )}
        {Object.entries(game.barricades).map(([k, b]) => {
          if (b.hp <= 0) return null;
          const [bx, by] = k.split(",").map(Number);
          return (
            <rect
              key={k}
              x={bx + 0.08}
              y={by + 0.08}
              width={0.84}
              height={0.84}
              fill={b.hp > 30 ? "#d6a44a" : "#c05a4a"}
            />
          );
        })}
        {game.soundWaves
          .filter((sw) => sw.maxR >= 7)
          .map((sw) => (
            <circle
              key={sw.id}
              cx={sw.pos.x}
              cy={sw.pos.y}
              r={Math.max(0.6, (sw.t / sw.dur) * sw.maxR * 0.45)}
              fill="none"
              stroke="#d6a44a"
              strokeWidth={0.18}
              opacity={Math.max(0, 1 - sw.t / sw.dur)}
            />
          ))}
        {game.entities.map((e) => {
          if (e.ejected) return null;
          const visible = p ? e.id === p.id || canSee(game, p, e, true) : true;
          const mem = p?.memory[e.id];
          const pos = visible ? e.pos : mem?.pos;
          if (!pos) return null;
          const isThreat = e.faction === "threat";
          return (
            <circle
              key={e.id}
              cx={pos.x}
              cy={pos.y}
              r={isThreat ? 0.58 : 0.42}
              fill={
                !visible
                  ? "transparent"
                  : e.dead
                    ? "#666c69"
                    : isThreat
                      ? "#c84b44"
                      : e.id === game.playerId
                        ? "#7ed6c8"
                        : "#c8b98f"
              }
              stroke={!visible ? (isThreat ? "#c84b44" : "#8fb6b0") : "none"}
              strokeWidth={0.22}
              strokeDasharray={visible ? undefined : "0.38 0.38"}
              opacity={visible ? 1 : Math.max(0.25, (mem?.confidence ?? 0.5) * 0.8)}
            />
          );
        })}
        {p && (
          <g transform={`translate(${p.pos.x} ${p.pos.y}) rotate(${(p.facing * 180) / Math.PI})`}>
            <path d="M0.95 0 L-0.5 0.5 L-0.5 -0.5 Z" fill="#7ed6c8" />
          </g>
        )}
      </svg>
      <div className="mt-1 flex items-center justify-between text-[7.5px] tracking-wider text-[#4f6663]">
        <span>◉ YOU</span>
        <span className="text-[#d6a44a]">■ SEAL</span>
        <span className="text-[#c84b44]">◉ 07</span>
      </div>
    </div>
  );
}

// ─── directives & 6-node ship systems LED strip ──────────────────────────────
export function ObjectivesPanel({ game }: { game: Game }) {
  const nodes = [
    ...game.ship.conduits.map((c) => ({ id: c.id, hp: c.hp })),
    { id: "O₂", hp: game.ship.scrubber.hp },
    { id: "RX", hp: game.ship.reactor.hp },
    { id: "COM", hp: game.ship.comms.hp },
  ];
  return (
    <div className="panel p-2.5">
      <div className="mb-1.5 flex items-center justify-between border-b border-[var(--line)] pb-1">
        <span className="text-[8.5px] tracking-[0.22em] text-[#7f9a96]">DIRECTIVES</span>
        <span className="text-[8px] tracking-widest text-[#4f6663]">
          {game.objectives.filter((o) => o.done).length}/{game.objectives.length}
        </span>
      </div>
      {game.objectives.map((o) => (
        <div key={o.id} className="mb-1 flex items-start gap-1.5">
          <span
            className="mt-[3px] inline-block h-2 w-2 shrink-0 border"
            style={{
              borderColor: o.done ? "#7fbfa8" : "#4f6663",
              background: o.done ? "#7fbfa8" : "transparent",
            }}
          />
          <span
            className="text-[9.5px] leading-snug"
            style={{ color: o.done ? "#6f8b87" : "#c8d6d2" }}
          >
            {o.text}
          </span>
        </div>
      ))}

      {/* Compact ship-system LED matrix */}
      <div className="mt-2 grid grid-cols-7 gap-1 border-t border-[var(--line)] pt-1.5">
        {nodes.map((n) => {
          const col = n.hp >= 95 ? "#7fbfa8" : n.hp >= 50 ? "#d6a44a" : "#c05a4a";
          return (
            <div key={n.id} className="border border-white/10 bg-black/30 py-0.5 text-center">
              <div className="text-[7px] text-[#5f7a78]">{n.id}</div>
              <div className="text-[8.5px] font-semibold tabular-nums" style={{ color: col }}>
                {Math.round(n.hp)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-2 border-t border-[var(--line)] pt-1.5">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[8.5px] tracking-[0.18em] text-[#7f9a96]">CREW COMPLIANCE</span>
          <span className="text-[8.5px] tabular-nums text-[#b98ad6]">
            {Math.round(game.threatTrust * 100)}%
          </span>
        </div>
        <div className="bar-track">
          <div
            className="bar-fill"
            style={{ width: `${game.threatTrust * 100}%`, background: "#b98ad6" }}
          />
        </div>
      </div>
    </div>
  );
}

// ─── comms & quick-chat ──────────────────────────────────────────────────────
export function CommsPanel({ game }: { game: Game }) {
  const p = getPlayer(game);
  const [filter, setFilter] = useState<"ALL" | "ALERT" | "RADIO">("ALL");
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [game.log.length, filter]);
  if (!p) return null;
  const lines = QUICK_CHAT[p.role];
  const filtered = game.log.filter((l) => {
    if (filter === "ALERT") return l.tone === "alert" || l.tone === "threat" || l.tone === "order";
    if (filter === "RADIO") return l.channel === "RADIO" || l.channel === "SHIP";
    return true;
  });

  return (
    <div className="panel flex min-h-0 flex-1 flex-col p-2.5">
      <div className="mb-1.5 flex items-center justify-between border-b border-[var(--line)] pb-1">
        <span className="text-[8.5px] tracking-[0.22em] text-[#7f9a96]">QUICK-CHAT</span>
        <span className="text-[7.5px] tracking-widest text-[#4f6663]">1–5</span>
      </div>
      <div className="mb-2 grid grid-cols-2 gap-1">
        {lines.map((l, i) => (
          <button
            key={l.label}
            onClick={() => doQuickChat(game, i)}
            className={`btn px-1.5 py-1 text-[8px] ${
              l.tone === "plea"
                ? "btn-amber"
                : l.tone === "threat"
                  ? "btn-rust"
                  : l.tone === "confused"
                    ? "border-[#b98ad6]/40 text-[#c9a6e0]"
                    : ""
            } ${i === 4 ? "col-span-2" : ""}`}
          >
            {i + 1} · {l.label}
          </button>
        ))}
      </div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[8.5px] tracking-[0.2em] text-[#7f9a96]">COMMS</span>
        <div className="flex gap-1">
          {(["ALL", "RADIO", "ALERT"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-1 text-[7px] tracking-wider cursor-pointer ${
                filter === f ? "text-[#7ed6c8] underline" : "text-[#4f6663] hover:text-[#8fb6b0]"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
      <div ref={logRef} className="scroll-thin min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
        {filtered.slice(-45).map((l) => (
          <div key={l.id} className="text-[9px] leading-snug">
            <span className="text-[#3f5451]">{formatTime(l.t)} </span>
            <span style={{ color: toneColor(l.tone) }}>{l.speaker}</span>
            <span className="text-[#4f6663]"> · </span>
            <span className="text-[#a9c4bf]">{l.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── LOS-honest crew manifest ────────────────────────────────────────────────
export function CrewRoster({
  game,
  onExamine,
}: {
  game: Game;
  onExamine: (target: ExamineTarget) => void;
}) {
  const p = getPlayer(game);
  const crew = game.entities.filter((e) => e.faction === "crew");
  return (
    <div className="panel p-2.5">
      <div className="mb-1.5 flex items-center justify-between border-b border-[var(--line)] pb-1">
        <span className="text-[8.5px] tracking-[0.22em] text-[#7f9a96]">MANIFEST</span>
        <span className="text-[8px] tracking-widest text-[#4f6663]">
          {crew.filter((c) => !c.dead).length}/{crew.length}
        </span>
      </div>
      <div className="scroll-thin max-h-[124px] space-y-1 overflow-y-auto pr-1">
        {crew.map((c) => {
          const isSelf = c.id === game.playerId;
          const visible = p ? isSelf || canSee(game, p, c, true) : false;
          const mem = p?.memory[c.id];
          const status = c.ejected
            ? "EJECTED"
            : visible
              ? c.dead
                ? "DECEASED"
                : c.unconscious
                  ? "UNCONSCIOUS"
                  : c.restrained
                    ? "RESTRAINED"
                    : c.downed
                      ? "DOWNED"
                      : `${STATE_LABEL[c.state]} · ${hesitationRung(c)}`
              : mem
                ? `LAST · ${roomName(roomAt(mem.pos.x, mem.pos.y))} ${Math.round(game.time - mem.t)}s`
                : "NO VISUAL";
          return (
            <button
              key={c.id}
              onClick={() => onExamine({ kind: "entity", id: c.id })}
              className="flex w-full cursor-pointer items-center justify-between gap-1 px-0.5 py-0.5 text-left hover:bg-white/5"
            >
              <div className="min-w-0">
                <div className="truncate text-[9.5px] text-[#c8d6d2]">
                  {isSelf ? "YOU" : c.name}
                  <span className="ml-1 text-[7.5px] text-[#5f7a78]">{ROLE_INFO[c.role].name}</span>
                </div>
                <div
                  className="truncate text-[7.5px] tracking-wider"
                  style={{
                    color:
                      c.ejected || (visible && c.dead)
                        ? "#c05a4a"
                        : visible
                          ? "#6f8b87"
                          : "#3f5451",
                  }}
                >
                  {visible && !c.ejected
                    ? `${status} · ${roomName(roomAt(c.pos.x, c.pos.y))}`
                    : status}
                </div>
              </div>
              <div className="w-9 shrink-0">
                {visible ? (
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.max(0, Math.min(100, (c.hp / c.maxHp) * 100))}%`,
                        background: c.dead
                          ? "#4a2a2a"
                          : c.hp > 55
                            ? "#7fbfa8"
                            : c.hp > 25
                              ? "#d6b46a"
                              : "#c05a4a",
                      }}
                    />
                  </div>
                ) : (
                  <div className="h-[3px] border-b border-dashed border-[#364947]" />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── contextual action strip & channel bar ───────────────────────────────────
export function ActionBar({
  game,
  onExamine,
}: {
  game: Game;
  onExamine: (target: ExamineTarget | null) => void;
}) {
  const p = getPlayer(game);
  const prompt = contextPrompt(game);
  if (!p) return null;
  const held = isHolding(game, p);
  const pickNearest = (): ExamineTarget | null =>
    game.hoverTarget ?? pickExamineTarget(game, game.aimPoint) ?? { kind: "entity", id: p.id };

  const actions: {
    key: string;
    label: string;
    fn: () => void;
    onUp?: () => void;
    cls?: string;
    disabled?: boolean;
  }[] = [
    {
      key: "LMB",
      label: p.weapon === "pistol" ? `FIRE (${p.ammo})` : "STRIKE",
      fn: () => doAttack(game),
      cls: "btn-rust",
      disabled: p.dead || p.downed || !!p.grabbedBy,
    },
    ...(p.secondaryWeapon !== "none"
      ? [{ key: "X", label: "SWAP", fn: () => doSwapWeapon(game), disabled: p.dead || p.downed }]
      : []),
    {
      key: "G",
      label: p.grabbedBy ? "BREAK" : held ? "RELEASE" : "GRAB",
      fn: () => doGrab(game),
      disabled: p.dead || p.downed,
    },
    {
      key: "SPC",
      label: p.grabbedBy ? "STRUGGLE!" : held ? "CHOKE" : "SHOVE",
      fn: () => setChoke(game, true),
      onUp: () => setChoke(game, false),
      cls: p.grabbedBy ? "btn-amber" : held ? "btn-rust" : undefined,
      disabled: p.dead || p.downed,
    },
    {
      key: "T",
      label: "THROW",
      fn: () => doThrow(game),
      disabled: !held,
      cls: held ? "btn-amber" : undefined,
    },
    {
      key: "Q",
      label: `LURE (${p.inventory.scrap})`,
      fn: () => doThrowLure(game),
      disabled: p.inventory.scrap <= 0 || p.dead || p.downed,
    },
    {
      key: "R",
      label: "ZIP-TIE",
      fn: () => doRestrain(game),
      disabled: p.inventory.ties <= 0 || p.dead || p.downed,
    },
    {
      key: "V",
      label: game.ejectT > 0 ? "ABORT!" : "EJECT",
      fn: () => (game.ejectT > 0 ? abortAirlock(game) : doEject(game)),
      cls: "btn-rust",
      disabled: p.dead || p.downed,
    },
    ...(p.faction === "crew"
      ? [
          {
            key: "B",
            label: `BAND (${p.inventory.bandages})`,
            fn: () => useBandage(game),
            disabled: p.inventory.bandages <= 0 || p.dead || p.downed,
          },          {
            key: "N",
            label: `STIM (${p.inventory.stims})`,
            fn: () => useStim(game),
            disabled: p.inventory.stims <= 0 || p.dead || p.downed,
          },
          {
            key: "Y",
            label: `NEURO (${p.inventory.neuro})`,
            fn: () => useNeuro(game),
            disabled: p.inventory.neuro <= 0 || p.dead || p.downed,
          },
        ]
      : [{ key: "B", label: "TEND", fn: () => useBandage(game), disabled: p.dead || p.downed }]),
    { key: "F", label: "EXAMINE", fn: () => onExamine(pickNearest()) },
    {
      key: "H",
      label: p.faction === "threat" ? "SOOTHE" : "STAND DOWN",
      fn: () => doGesture(game),
      disabled: p.dead || p.downed,
    },
  ];  const channelPct =
    p.workT > 0 ? Math.min(100, (1 - p.workT / Math.max(0.1, p.workMax)) * 100) : 0;
  const sealPct = game.ejectT > 0 ? Math.max(0, Math.min(100, (game.airlockSealHp / 60) * 100)) : 0;
  const launchPct =
    game.ship.shuttleReady && game.ship.launchT > 0.05
      ? Math.min(100, (game.ship.launchT / LAUNCH_TIME) * 100)
      : 0;

  return (
    <div className="pointer-events-none flex shrink-0 flex-col items-center gap-1.5 p-2">      {game.ejectT > 0 && (
        <div className="panel w-64 border-[#c05a4a]/50 px-3 py-1.5">
          <div className="mb-1 flex justify-between text-[8.5px] tracking-[0.18em] text-[#ff9a80]">
            <span>AIRLOCK MAG-SEAL</span>
            <span>{Math.round(sealPct)}%</span>
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${sealPct}%`, background: "#e06a5a" }} />
          </div>
        </div>
      )}      {game.ejectT > 0 && (
        <div className="panel w-64 border-[#c05a4a]/50 px-3 py-1.5">
          <div className="mb-1 flex justify-between text-[8.5px] tracking-[0.18em] text-[#ff9a80]">
            <span>AIRLOCK MAG-SEAL</span>
            <span>{Math.round(sealPct)}%</span>
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${sealPct}%`, background: "#e06a5a" }} />
          </div>
        </div>
      )}      {game.ejectT > 0 && (
        <div className="panel w-64 border-[#c05a4a]/50 px-3 py-1.5">
          <div className="mb-1 flex justify-between text-[8.5px] tracking-[0.18em] text-[#ff9a80]">
            <span>AIRLOCK MAG-SEAL</span>
            <span>{Math.round(sealPct)}%</span>
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${sealPct}%`, background: "#e06a5a" }} />
          </div>
        </div>
      )}      {game.ejectT > 0 && (
        <div className="panel w-64 border-[#c05a4a]/50 px-3 py-1.5">
          <div className="mb-1 flex justify-between text-[8.5px] tracking-[0.18em] text-[#ff9a80]">
            <span>AIRLOCK MAG-SEAL</span>
            <span>{Math.round(sealPct)}%</span>
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${sealPct}%`, background: "#e06a5a" }} />
          </div>
        </div>
      )}      {game.ejectT > 0 && (
        <div className="panel w-64 border-[#c05a4a]/50 px-3 py-1.5">
          <div className="mb-1 flex justify-between text-[8.5px] tracking-[0.18em] text-[#ff9a80]">
            <span>AIRLOCK MAG-SEAL</span>
            <span>{Math.round(sealPct)}%</span>
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${sealPct}%`, background: "#e06a5a" }} />
          </div>
        </div>
      )}      {game.ejectT > 0 && (
        <div className="panel w-64 border-[#c05a4a]/50 px-3 py-1.5">
          <div className="mb-1 flex justify-between text-[8.5px] tracking-[0.18em] text-[#ff9a80]">
            <span>AIRLOCK MAG-SEAL</span>
            <span>{Math.round(sealPct)}%</span>
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${sealPct}%`, background: "#e06a5a" }} />
          </div>
        </div>
      )}
      {(channelPct > 0 || launchPct > 0) && (
        <div className="panel w-64 px-3 py-1.5">
          <div className="mb-1 flex justify-between text-[8.5px] tracking-[0.18em] text-[#7ed6c8]">
            <span>{channelPct > 0 ? p.workLabel : "SHUTTLE LAUNCH"}</span>
            <span>{Math.round(channelPct > 0 ? channelPct : launchPct)}%</span>
          </div>
          <div className="bar-track">
            <div
              className="bar-fill"
              style={{ width: `${channelPct > 0 ? channelPct : launchPct}%`, background: "#7ed6c8" }}
            />
          </div>
        </div>
      )}
      {prompt && (
        <div className="pointer-events-auto panel flex items-center gap-2 px-3 py-1">
          <span className="chip border-[#d6a44a]/55 text-[#e8c98a]">{prompt.key}</span>
          <span className="text-[9.5px] tracking-[0.15em] text-[#e2dcd0]">{prompt.label}</span>
        </div>
      )}
      <div className="pointer-events-auto panel flex max-w-full flex-wrap items-center justify-center gap-1 p-1">
        {actions.map((a) => (
          <button
            key={a.key}
            disabled={a.disabled}
            onPointerDown={(ev) => {
              ev.preventDefault();
              if (!a.disabled) a.fn();
            }}
            onPointerUp={a.onUp}
            onPointerLeave={a.onUp}
            className={`btn px-2 py-1 text-[9px] ${a.cls ?? ""}`}
            title={`${a.key} — ${a.label}`}
          >
            <span className="mr-1 text-[7.5px] text-[#5f7a78]">{a.key}</span>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── toasts, pause banner & threat telemetry ─────────────────────────────────
export function ToastLayer({ game }: { game: Game }) {
  if (!game.toast) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-14 z-30 -translate-x-1/2">
      <div className="panel border-[#d6a44a]/45 px-4 py-1 text-[10px] tracking-[0.2em] text-[#e8c98a] fade">
        {game.toast.text}
      </div>
    </div>
  );
}

export function TacticalPauseBanner({ game, modalOpen }: { game: Game; modalOpen: boolean }) {
  if (!game.paused || modalOpen || game.ending) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-3 z-30 -translate-x-1/2">
      <div className="panel border-[#d6a44a]/60 bg-[#0a0f11]/92 px-3.5 py-1 text-[9.5px] tracking-[0.26em] text-[#e8c98a]">
        ❚❚ TACTICAL PAUSE · [P] RESUME · [F] EXAMINE
      </div>
    </div>
  );
}

export function ThreatIndicator({ game }: { game: Game }) {
  const p = getPlayer(game);
  const t = getThreat(game);
  if (!p || !t || t.dead || p.faction === "threat") return null;
  const visible = canSee(game, p, t, false);
  const mem = p.memory[t.id];
  if (!visible && !mem) return null;
  const pos = visible ? t.pos : mem.pos;
  const d = Math.hypot(pos.x - p.pos.x, pos.y - p.pos.y);
  const hes = hesitation(p);
  return (
    <div
      className={`pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 ${
        game.paused ? "top-11" : "top-3"
      }`}
    >
      <div
        className="panel flex items-center gap-2 px-3 py-1"
        style={{ borderColor: visible ? "rgba(200,75,68,0.72)" : "rgba(192,90,74,0.28)" }}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#c84b44] pulse-soft" />
        <span className="text-[9px] tracking-[0.2em] text-[#e08a7a]">
          {visible ? "UNIT 07 — VISUAL" : "UNIT 07 — GHOST"}
        </span>
        <span className="text-[9px] tabular-nums text-[#7f9a96]">{d.toFixed(1)}m</span>
        <span className="text-[9px] text-[#b98ad6]">
          TRUST {Math.round(game.threatTrust * 100)}%
        </span>
        {hes > 0.5 && <span className="text-[8px] text-[#8fd6c0]">RESTRAINED</span>}
      </div>
    </div>
  );
}

export function ThreatBadge({
  game,
  onExamine,
}: {
  game: Game;
  onExamine: (target: ExamineTarget) => void;
}) {
  const p = getPlayer(game);
  const t = getThreat(game);
  if (!t || p?.faction === "threat") return null;
  const visible = p ? canSee(game, p, t, true) : false;
  const mem = p?.memory[t.id];
  const label = t.ejected
    ? "EJECTED"
    : t.dead && visible
      ? "TERMINATED"
      : visible
        ? t.restrained
          ? "RESTRAINED"
          : t.downed
            ? "DOWNED"
            : "VISUAL"
        : mem
          ? `GHOST ${Math.round(game.time - mem.t)}s`
          : "NO SIGNAL";

  return (
    <button
      onClick={() => onExamine({ kind: "entity", id: t.id })}
      className="panel w-full cursor-pointer px-2.5 py-2 text-left transition-colors hover:border-[#c05a4a]/55"
    >
      <div className="flex items-center justify-between">
        <span className="text-[8.5px] tracking-[0.2em] text-[#7f9a96]">UNIT 07</span>
        <span className="text-[8.5px] text-[#e08a7a]">{label}</span>
      </div>
      {visible || t.ejected ? (
        <div className="mt-1 bar-track">
          <div
            className="bar-fill"
            style={{
              width: `${Math.max(0, Math.min(100, (t.hp / t.maxHp) * 100))}%`,
              background: "#c84b44",
            }}
          />
        </div>
      ) : (
        <div className="mt-1.5 h-[3px] border-b border-dashed border-[#5a302c]" />
      )}
      {game.adaptive.learned.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {game.adaptive.learned.map((ad) => (
            <span key={ad} className="chip border-[#c05a4a]/40 text-[7px] text-[#e6a294]">
              {ad.replace("_", " ")}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}

export function ScreenEffects({ game }: { game: Game }) {
  const p = getPlayer(game);
  if (!p) return null;
  const bleedAlpha =
    p.faction === "crew" && (p.hp < 40 || p.bleed > 25)
      ? Math.min(0.42, (Math.max(0, 40 - p.hp) / 40) * 0.3 + (p.bleed / 100) * 0.22)
      : 0;
  const o2Alpha = p.o2 < 45 ? Math.min(0.38, ((45 - p.o2) / 45) * 0.38) : 0;
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-10 scanlines vignette" />
      {bleedAlpha > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-[12] pulse-soft"
          style={{
            background: `radial-gradient(ellipse at center, transparent 48%, rgba(165,28,24,${bleedAlpha}) 100%)`,
          }}
        />
      )}
      {o2Alpha > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-[13]"
          style={{
            background: `radial-gradient(ellipse at center, transparent 40%, rgba(14,48,62,${o2Alpha}) 100%)`,
          }}
        />
      )}
      {p.sync >= 65 && (
        <div
          className="pointer-events-none absolute inset-0 z-[14] border-2"
          style={{
            borderColor: p.sync >= 85 ? "rgba(192,90,74,0.4)" : "rgba(185,138,214,0.28)",
            boxShadow: "inset 0 0 48px rgba(185,138,214,0.12)",
          }}
        />
      )}
    </>
  );
}
