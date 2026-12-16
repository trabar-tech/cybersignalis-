import { Fragment, type ReactNode, useMemo, useState } from "react";
import titleArt from "@/assets/title.jpg";
import {
  ALL_ENDINGS,
  CYBERWARE,
  MUTATOR_PRESETS,
  ROLE_INFO,
  SLOT_NAMES,
  abortAirlock,
  doEject,
  doRestrain,
  examineAny,
  formatTime,
  getPlayer,
  harvest,
  installCyber,
  interactProp,  loadRelationships,
  loadRunArchive,
  setSpeed,
  startDrag,
  toggleDoorBarricade,
  useBandage,
} from "@/game/engine";
import {
  DOORS,
  MAP_ROWS,
  PROPS,
  ROOMS,
  exportBlueprintJson,
  validateShipDetailed,
} from "@/game/ship";
import type { CyberId, ExamineTarget, Game, GameOptions, RoleId } from "@/game/types";

// ─── title screen ────────────────────────────────────────────────────────────
const ROLE_ORDER: RoleId[] = ["engineer", "surgeon", "security", "quartermaster", "rogue"];

export function TitleScreen({
  config,
  setConfig,
  onStart,
  onVault,
}: {
  config: GameOptions;
  setConfig: (c: GameOptions) => void;
  onStart: () => void;
  onVault: () => void;
}) {
  const patch = (p: Partial<GameOptions>) => setConfig({ ...config, ...p });
  const rules = useMemo(() => validateShipDetailed(), []);
  const passCount = rules.filter((r) => r.ok).length;
  const archive = useMemo(() => loadRunArchive(), []);
  const unlocked = useMemo(() => new Set(archive.map((r) => r.ending)), [archive]);

  return (
    <div className="relative h-full w-full overflow-y-auto scroll-thin bg-[#05080a]">
      {/* Hero corridor artwork — framed so the silhouette stays crisp */}
      <div
        className="pointer-events-none fixed inset-0 bg-cover bg-center opacity-75"
        style={{ backgroundImage: `url(${titleArt})`, backgroundPosition: "center 38%" }}
      />
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(5,8,10,0.48) 0%, rgba(5,8,10,0.28) 28%, rgba(5,8,10,0.82) 58%, rgba(5,8,10,0.96) 100%)",
        }}
      />
      <div className="pointer-events-none fixed inset-0 scanlines" />

      <div className="relative mx-auto flex min-h-full max-w-6xl flex-col justify-between px-5 py-6">
        {/* Top atmospheric header leaving center silhouette visible */}
        <header className="mb-10 flex flex-wrap items-start justify-between gap-4 sm:mb-16">
          <div>
            <div className="mb-1.5 flex items-center gap-2 text-[9px] tracking-[0.34em] text-[#7ed6c8]">
              <span className="inline-block h-1.5 w-1.5 bg-[#c84b44]" />
              PALE HORSE · SALVAGE TUG · REGISTRY 07
            </div>
            <h1 className="font-display title-glow text-5xl font-semibold leading-none tracking-[0.16em] text-[#ece6d8] sm:text-7xl">
              HOLLOW VESSEL
            </h1>
            <p className="mt-2 max-w-md text-[10.5px] leading-relaxed tracking-[0.06em] text-[#b4c9c4]">
              Systemic isometric survival-horror sandbox. Six sealed compartments, one shift, one
              towering Replika unit in Cargo. Contain it, earn a ceasefire, restore the hull, or
              die trying.
            </p>
          </div>
          <div className="panel px-3 py-2 text-right text-[8.5px] leading-relaxed tracking-[0.18em] text-[#7f9a96]">
            <div className="text-[#ded8c8]">BUILD 0.3 · M1/M2 CONSOLIDATED</div>
            <div>SINGLE PLAYER · PC</div>
            <div className={passCount === rules.length ? "text-[#7ed6c8]" : "text-[#e08a7a]"}>
              {passCount}/{rules.length} HULL CHECKS PASS
            </div>
            <div className="text-[#d6a44a]">
              ENDINGS {unlocked.size}/{ALL_ENDINGS.length}
            </div>
          </div>
        </header>

        {/* Lower tactical setup deck */}
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <section className="space-y-3.5">
            <div>
              <SectionTitle
                index="01"
                title="SELECT PERSPECTIVE"
                hint="Four crew occupations or direct control of Unit 07."
              />
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {ROLE_ORDER.map((r) => {
                  const info = ROLE_INFO[r];
                  const active = config.role === r;
                  return (
                    <button
                      key={r}
                      onClick={() => patch({ role: r })}
                      className={`panel group relative cursor-pointer overflow-hidden p-2.5 text-left transition-all ${
                        active ? "border-[#7ed6c8]/75" : "hover:border-[#7ed6c8]/35"
                      }`}
                      style={
                        active ? { boxShadow: `inset 0 0 36px -18px ${info.color}` } : undefined
                      }
                    >
                      <div
                        className="absolute left-0 top-0 h-full w-[3px]"
                        style={{ background: active ? info.color : "transparent" }}
                      />
                      <div className="flex items-center justify-between">
                        <span
                          className="font-display text-lg font-semibold tracking-[0.16em]"
                          style={{ color: active ? info.color : "#d0dcd8" }}
                        >
                          {info.name}
                        </span>
                        <span className="text-[7.5px] tracking-widest text-[#5f7a78]">
                          {info.code}
                        </span>
                      </div>
                      <p className="mt-1 text-[9.5px] leading-snug text-[#8da8a3]">{info.blurb}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <span className="chip border-white/10 text-[#8fb6b0]">
                          {info.weapon.toUpperCase()}
                        </span>
                        {info.secondary !== "none" && (
                          <span className="chip border-white/10 text-[#7f9a96]">
                            +{info.secondary.toUpperCase()}
                          </span>
                        )}
                        {info.cyber.map((c) => (
                          <span key={c} className="chip border-[#b98ad6]/35 text-[#c9a6e0]">
                            {SLOT_NAMES[CYBERWARE[c].slot]}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <SectionTitle
                  index="02"
                  title="SANDBOX MUTATORS"
                  hint="Also editable live in Pause Menu."
                />
                <div className="flex flex-wrap gap-1">
                  {MUTATOR_PRESETS.map((pr) => (
                    <button
                      key={pr.id}
                      onClick={() => patch(pr.patch)}
                      className="btn px-2 py-0.5 text-[8px]"
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="panel grid gap-x-5 gap-y-2.5 p-3 sm:grid-cols-2">
                <Slider
                  label="THREAT AGGRESSION"
                  value={config.aggression}
                  min={0.4}
                  max={2}
                  step={0.1}
                  onChange={(v) => patch({ aggression: v })}
                  fmt={(v) => `${v.toFixed(1)}×`}
                />
                <Slider
                  label="MUTATION / DECAY RATE"
                  value={config.mutation}
                  min={0}
                  max={2}
                  step={0.1}
                  onChange={(v) => patch({ mutation: v })}
                  fmt={(v) => `${v.toFixed(1)}×`}
                />
                <Slider
                  label="CREW TRAIT SPREAD"
                  value={config.traitSpread}
                  min={0}
                  max={2}
                  step={0.1}
                  onChange={(v) => patch({ traitSpread: v })}
                  fmt={(v) => `${v.toFixed(1)}×`}
                />
                <Slider
                  label="RESOURCE SCARCITY"
                  value={config.scarcity}
                  min={0.5}
                  max={2}
                  step={0.1}
                  onChange={(v) => patch({ scarcity: v })}
                  fmt={(v) => `${v.toFixed(1)}×`}
                />
                <Slider
                  label="CREW MANIFEST SIZE"
                  value={config.npcCount}
                  min={3}
                  max={8}
                  step={1}
                  onChange={(v) => patch({ npcCount: v })}
                  fmt={(v) => `${v} NPC`}
                />
                <div className="grid grid-cols-2 gap-1.5 self-end">
                  <button
                    onClick={() => patch({ darkness: !config.darkness })}
                    className={`btn py-1.5 ${config.darkness ? "border-[#7ed6c8]/60 text-[#d8f5ee]" : ""}`}
                  >
                    {config.darkness ? "◉ DARKNESS" : "○ DARKNESS"}
                  </button>
                  <button
                    onClick={() => patch({ adaptiveLearning: !config.adaptiveLearning })}
                    className={`btn py-1.5 ${
                      config.adaptiveLearning ? "border-[#d6a44a]/60 text-[#e8c98a]" : ""
                    }`}
                  >
                    {config.adaptiveLearning ? "◉ ADAPTIVE AI" : "○ ADAPTIVE AI"}
                  </button>
                </div>
              </div>
            </div>
          </section>

          <aside className="flex flex-col gap-2.5">
            <button
              onClick={onStart}
              className="group relative w-full cursor-pointer overflow-hidden border border-[#7ed6c8]/70 bg-[#7ed6c8]/14 px-4 py-4 text-left transition-all hover:bg-[#7ed6c8]/24"
            >
              <div className="font-display text-2xl font-semibold tracking-[0.24em] text-[#e6faf5]">
                BEGIN SHIFT
              </div>
              <div className="text-[9px] tracking-[0.2em] text-[#9ec4bc]">
                {config.role === "rogue"
                  ? "WAKE AS UNIT 07 · CARGO"
                  : `WAKE AS ${ROLE_INFO[config.role].name} · QUARTERS`}
              </div>
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-2xl text-[#7ed6c8] transition-transform group-hover:translate-x-1">
                →
              </div>
            </button>

            <button onClick={onVault} className="btn py-2.5">
              DESIGN VAULT & HULL TOOLING · {VAULT_FILES.length} DOCS
            </button>

            <div className="panel p-3">
              <div className="mb-1.5 text-[8.5px] tracking-[0.22em] text-[#7ed6c8]">
                SHIFT BRIEF
              </div>
              <div className="space-y-1.5 text-[9.5px] leading-snug text-[#9ab8b2]">
                <p>
                  <span className="text-[#e8c98a]">CONTAIN.</span> Every room is bulkhead-sealed.
                  Barricade hatches, toss scrap lures, trap or zip-tie Unit 07, and cycle the
                  starboard Airlock from its exterior console.
                </p>
                <p>
                  <span className="text-[#e8c98a]">RESTRAINT.</span> Crew read Threat Intent.
                  Standing down (H) and sparing downed hands shifts them from PANIC to COMPLY.
                </p>
              </div>
            </div>

            <div className="panel p-3">
              <div className="mb-1.5 text-[8.5px] tracking-[0.22em] text-[#7f9a96]">CONTROLS</div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[8.5px]">
                <Key k="WASD" v="MOVE" />
                <Key k="SHIFT" v="SPRINT" />
                <Key k="RMB" v="FOCUS AIM" />
                <Key k="LMB" v="FIRE / STRIKE" />
                <Key k="X" v="SWAP WEAPON" />
                <Key k="SPC" v="SHOVE/CHOKE" />
                <Key k="G / T" v="GRAB / THROW" />
                <Key k="Q" v="SCRAP LURE" />
                <Key k="E" v="USE / DRAG" />
                <Key k="⇧E" v="WIFE CARRY" />
                <Key k="R / V" v="TIE / EJECT" />
                <Key k="B / N" v="BAND·TEND / STIM" />
                <Key k="Y" v="NEURO-SUPPRESSANT" />
                <Key k="Y" v="NEURO-SUPPRESSANT" />
                <Key k="Y" v="NEURO-SUPPRESSANT" />
                <Key k="Y" v="NEURO-SUPPRESSANT" />
                <Key k="Y" v="NEURO-SUPPRESSANT" />
                <Key k="Y" v="NEURO-SUPPRESSANT" />
                <Key k="F" v="EXAMINE" />
                <Key k="H" v="STAND DOWN·SOOTHE" />
                <Key k="1–5" v="QUICK-CHAT" />
                <Key k="TAB" v="FP VISOR" />
                <Key k="WHEEL" v="ZOOM" />
                <Key k="P" v="PAUSE" />
                <Key k="C / M" v="HUD / MUTE" />
              </div>
            </div>            {(() => {
              const rels = loadRelationships();
              const entries = Object.entries(rels)
                .filter(([, r]) => r.shifts > 0)
                .sort((a, b) => b[1].trust + b[1].kills - (a[1].trust + a[1].kills))
                .slice(0, 3);
              if (!entries.length) return null;
              return (
                <div className="panel p-2.5">
                  <div className="mb-1 text-[8px] tracking-[0.2em] text-[#7f9a96]">
                    CREW REMEMBERS YOU
                  </div>
                  <div className="space-y-1">
                    {entries.map(([name, r]) => (
                      <div key={name} className="flex items-center justify-between text-[8.5px] text-[#9ab8b2]">
                        <span className="truncate">{name}</span>
                        <span className="ml-2 shrink-0 tabular-nums">
                          <span className="text-[#7fbfa8]">{r.trust} trust</span>
                          {r.kills > 0 && <span className="text-[#e08a7a]"> · {r.kills} grudge</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}            {(() => {
              const rels = loadRelationships();
              const entries = Object.entries(rels)
                .filter(([, r]) => r.shifts > 0)
                .sort((a, b) => b[1].trust + b[1].kills - (a[1].trust + a[1].kills))
                .slice(0, 3);
              if (!entries.length) return null;
              return (
                <div className="panel p-2.5">
                  <div className="mb-1 text-[8px] tracking-[0.2em] text-[#7f9a96]">
                    CREW REMEMBERS YOU
                  </div>
                  <div className="space-y-1">
                    {entries.map(([name, r]) => (
                      <div key={name} className="flex items-center justify-between text-[8.5px] text-[#9ab8b2]">
                        <span className="truncate">{name}</span>
                        <span className="ml-2 shrink-0 tabular-nums">
                          <span className="text-[#7fbfa8]">{r.trust} trust</span>
                          {r.kills > 0 && <span className="text-[#e08a7a]"> · {r.kills} grudge</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}            {(() => {
              const rels = loadRelationships();
              const entries = Object.entries(rels)
                .filter(([, r]) => r.shifts > 0)
                .sort((a, b) => b[1].trust + b[1].kills - (a[1].trust + a[1].kills))
                .slice(0, 3);
              if (!entries.length) return null;
              return (
                <div className="panel p-2.5">
                  <div className="mb-1 text-[8px] tracking-[0.2em] text-[#7f9a96]">
                    CREW REMEMBERS YOU
                  </div>
                  <div className="space-y-1">
                    {entries.map(([name, r]) => (
                      <div key={name} className="flex items-center justify-between text-[8.5px] text-[#9ab8b2]">
                        <span className="truncate">{name}</span>
                        <span className="ml-2 shrink-0 tabular-nums">
                          <span className="text-[#7fbfa8]">{r.trust} trust</span>
                          {r.kills > 0 && <span className="text-[#e08a7a]"> · {r.kills} grudge</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}            {(() => {
              const rels = loadRelationships();
              const entries = Object.entries(rels)
                .filter(([, r]) => r.shifts > 0)
                .sort((a, b) => b[1].trust + b[1].kills - (a[1].trust + a[1].kills))
                .slice(0, 3);
              if (!entries.length) return null;
              return (
                <div className="panel p-2.5">
                  <div className="mb-1 text-[8px] tracking-[0.2em] text-[#7f9a96]">
                    CREW REMEMBERS YOU
                  </div>
                  <div className="space-y-1">
                    {entries.map(([name, r]) => (
                      <div key={name} className="flex items-center justify-between text-[8.5px] text-[#9ab8b2]">
                        <span className="truncate">{name}</span>
                        <span className="ml-2 shrink-0 tabular-nums">
                          <span className="text-[#7fbfa8]">{r.trust} trust</span>
                          {r.kills > 0 && <span className="text-[#e08a7a]"> · {r.kills} grudge</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}            {(() => {
              const rels = loadRelationships();
              const entries = Object.entries(rels)
                .filter(([, r]) => r.shifts > 0)
                .sort((a, b) => b[1].trust + b[1].kills - (a[1].trust + a[1].kills))
                .slice(0, 3);
              if (!entries.length) return null;
              return (
                <div className="panel p-2.5">
                  <div className="mb-1 text-[8px] tracking-[0.2em] text-[#7f9a96]">
                    CREW REMEMBERS YOU
                  </div>
                  <div className="space-y-1">
                    {entries.map(([name, r]) => (
                      <div key={name} className="flex items-center justify-between text-[8.5px] text-[#9ab8b2]">
                        <span className="truncate">{name}</span>
                        <span className="ml-2 shrink-0 tabular-nums">
                          <span className="text-[#7fbfa8]">{r.trust} trust</span>
                          {r.kills > 0 && <span className="text-[#e08a7a]"> · {r.kills} grudge</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}            {(() => {
              const rels = loadRelationships();
              const entries = Object.entries(rels)
                .filter(([, r]) => r.shifts > 0)
                .sort((a, b) => b[1].trust + b[1].kills - (a[1].trust + a[1].kills))
                .slice(0, 3);
              if (!entries.length) return null;
              return (
                <div className="panel p-2.5">
                  <div className="mb-1 text-[8px] tracking-[0.2em] text-[#7f9a96]">
                    CREW REMEMBERS YOU
                  </div>
                  <div className="space-y-1">
                    {entries.map(([name, r]) => (
                      <div key={name} className="flex items-center justify-between text-[8.5px] text-[#9ab8b2]">
                        <span className="truncate">{name}</span>
                        <span className="ml-2 shrink-0 tabular-nums">
                          <span className="text-[#7fbfa8]">{r.trust} trust</span>
                          {r.kills > 0 && <span className="text-[#e08a7a]"> · {r.kills} grudge</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}            {(() => {
              const rels = loadRelationships();
              const entries = Object.entries(rels)
                .filter(([, r]) => r.shifts > 0)
                .sort((a, b) => b[1].trust + b[1].kills - (a[1].trust + a[1].kills))
                .slice(0, 3);
              if (!entries.length) return null;
              return (
                <div className="panel p-2.5">
                  <div className="mb-1 text-[8px] tracking-[0.2em] text-[#7f9a96]">
                    CREW REMEMBERS YOU
                  </div>
                  <div className="space-y-1">
                    {entries.map(([name, r]) => (
                      <div key={name} className="flex items-center justify-between text-[8.5px] text-[#9ab8b2]">
                        <span className="truncate">{name}</span>
                        <span className="ml-2 shrink-0 tabular-nums">
                          <span className="text-[#7fbfa8]">{r.trust} trust</span>
                          {r.kills > 0 && <span className="text-[#e08a7a]"> · {r.kills} grudge</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}            {(() => {
              const rels = loadRelationships();
              const entries = Object.entries(rels)
                .filter(([, r]) => r.shifts > 0)
                .sort((a, b) => b[1].trust + b[1].kills - (a[1].trust + a[1].kills))
                .slice(0, 3);
              if (!entries.length) return null;
              return (
                <div className="panel p-2.5">
                  <div className="mb-1 text-[8px] tracking-[0.2em] text-[#7f9a96]">
                    CREW REMEMBERS YOU
                  </div>
                  <div className="space-y-1">
                    {entries.map(([name, r]) => (
                      <div key={name} className="flex items-center justify-between text-[8.5px] text-[#9ab8b2]">
                        <span className="truncate">{name}</span>
                        <span className="ml-2 shrink-0 tabular-nums">
                          <span className="text-[#7fbfa8]">{r.trust} trust</span>
                          {r.kills > 0 && <span className="text-[#e08a7a]"> · {r.kills} grudge</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
            {archive.length > 0 && (
              <div className="panel p-2.5">
                <div className="mb-1 flex items-center justify-between text-[8px] tracking-[0.2em] text-[#7f9a96]">
                  <span>SHIFT ARCHIVE</span>
                  <span>
                    {unlocked.size}/{ALL_ENDINGS.length} ENDINGS
                  </span>
                </div>
                <div className="space-y-1">
                  {archive.slice(0, 3).map((rec) => (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between text-[8.5px] text-[#9ab8b2]"
                    >
                      <span className="truncate">
                        {rec.name} ·{" "}
                        <span
                          style={{
                            color:
                              rec.ending === "death" || rec.ending === "unit_terminated"
                                ? "#e08a7a"
                                : "#7ed6c8",
                          }}
                        >
                          {rec.ending.replace(/_/g, " ").toUpperCase()}
                        </span>
                      </span>
                      <span className="ml-2 shrink-0 tabular-nums text-[#5f7a78]">
                        {formatTime(rec.time)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ index, title, hint }: { index: string; title: string; hint: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-[9px] tracking-widest text-[#7ed6c8]">{index}</span>
      <span className="font-display text-sm font-semibold tracking-[0.24em] text-[#e2dcd0]">
        {title}
      </span>
      {hint && <span className="hidden text-[8.5px] text-[#6a8580] sm:inline">— {hint}</span>}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  fmt,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  fmt: (v: number) => string;
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[8.5px] tracking-[0.16em] text-[#7f9a96]">{label}</span>
        <span className="text-[9px] tabular-nums text-[#d6a44a]">{fmt(value)}</span>
      </div>
      <input
        type="range"
        className="w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function Key({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center gap-1">
      <span className="border border-white/15 px-1 text-[7.5px] text-[#d8d2c2]">{k}</span>
      <span className="truncate text-[7.5px] text-[#6f8b87]">{v}</span>
    </div>
  );
}

// Obsidian Vault Browser: linked Markdown and a live 10-rule hull validator.
const VAULT_FILES = [
  { id: "00_Master_GDD", title: "Master GDD", tag: "CORE" },
  { id: "01_Engine_&_Camera", title: "Engine & Camera", tag: "ARCH" },
  { id: "02_PZ_Combat_&_Signalis_Aim", title: "Combat × Aim", tag: "MECH" },
  { id: "03_AI_GOAP_&_Reactions", title: "AI & Psychology", tag: "AI" },
  { id: "04_Cybernetics_&_Moodles", title: "Cyberware & Surgery", tag: "MECH" },
  { id: "05_Ship_Map_&_Tooling", title: "Ship Map & Tooling", tag: "WORLD" },
  { id: "06_Milestones_Roadmap", title: "Milestones & Q&A", tag: "PLAN" },
  { id: "07_Persons_&_Models", title: "Persons & Models", tag: "MECH" },
  { id: "08_Overhaul_Audit", title: "Overhaul Audit", tag: "PLAN" },
  { id: "09_Perception_&_Pursuit", title: "Perception & Pursuit", tag: "AI" },
];

const VAULT_RAW = import.meta.glob("../../public/vault/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

function vaultDoc(id: string): string {
  const key = Object.keys(VAULT_RAW).find((k) => k.endsWith(`${id}.md`));
  return key ? VAULT_RAW[key] : "";
}

function parseVaultNote(raw: string): { meta: Record<string, string>; body: string } {
  if (!raw.startsWith("---")) return { meta: {}, body: raw };
  const end = raw.indexOf("\n---", 3);
  if (end < 0) return { meta: {}, body: raw };
  const meta: Record<string, string> = {};
  for (const line of raw.slice(4, end).split("\n")) {
    const colon = line.indexOf(":");
    if (colon > 0) {
      meta[line.slice(0, colon).trim()] = line.slice(colon + 1).trim().replace(/^"|"$/g, "");
    }
  }
  return { meta, body: raw.slice(end + 4).trim() };
}

function renderInline(text: string, onJump: (id: string) => void): ReactNode[] {
  const tokens = text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("[[") && tok.endsWith("]]")) {
      const target = tok.slice(2, -2).trim();
      const valid = VAULT_FILES.some((f) => f.id === target);
      return (
        <button
          key={i}
          onClick={() => valid && onJump(target)}
          className="mx-0.5 inline cursor-pointer border border-[#7ed6c8]/40 bg-[#7ed6c8]/10 px-1 text-[10.5px] text-[#7ed6c8] hover:bg-[#7ed6c8]/25"
        >
          {target}
        </button>
      );
    }
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-[#e8e2d2]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code key={i} className="bg-white/8 px-1 py-0.5 text-[10px] text-[#e8c98a]">
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={i} className="italic text-[#cde0db]">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

function VaultMarkdown({ body, onJump }: { body: string; onJump: (id: string) => void }) {
  const lines = body.split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    // Fenced code block
    if (line.trim().startsWith("```")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <pre
          key={blocks.length}
          className="my-3 overflow-x-auto border border-[var(--line)] bg-[#040709] p-3 text-[10.5px] leading-relaxed text-[#9fc2bc]"
        >
          {buf.join("\n")}
        </pre>
      );
      continue;
    }
    // Headings
    if (line.startsWith("# ")) {
      blocks.push(
        <h1
          key={blocks.length}
          className="font-display mb-3 border-b border-[var(--line)] pb-1.5 text-2xl font-semibold tracking-[0.14em] text-[#ece6d8]"
        >
          {line.slice(2)}
        </h1>
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(
        <h2
          key={blocks.length}
          className="font-display mb-2 mt-5 text-lg font-semibold tracking-[0.14em] text-[#7ed6c8]"
        >
          {line.slice(3)}
        </h2>
      );
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      blocks.push(
        <h3
          key={blocks.length}
          className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#e8c98a]"
        >
          {line.slice(4)}
        </h3>
      );
      i++;
      continue;
    }
    // Blockquote
    if (line.startsWith("> ")) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].startsWith("> ")) {
        buf.push(lines[i].slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={blocks.length}
          className="my-3 border-l-2 border-[#d6a44a]/70 bg-[#d6a44a]/6 px-3 py-2 text-[11px] leading-relaxed text-[#dfd5be]"
        >
          {renderInline(buf.join(" "), onJump)}
        </blockquote>
      );
      continue;
    }
    // Markdown table
    if (line.includes("|") && i + 1 < lines.length && /^\|?[\s\-:|]+\|[\s\-:|]*$/.test(lines[i + 1])) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={blocks.length} className="my-3 overflow-x-auto border border-[var(--line)]">
          <table className="w-full border-collapse text-left text-[10px]">
            <thead className="bg-[#7ed6c8]/8 text-[#7ed6c8]">
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi} className="border-b border-[var(--line)] px-2.5 py-1.5 font-semibold tracking-wider">
                    {renderInline(h, onJump)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                  {r.map((c, ci) => (
                    <td key={ci} className="px-2.5 py-1.5 align-top text-[#b2ccc7]">
                      {renderInline(c, onJump)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }
    // List items (bullet, checkbox, or numbered)
    if (/^(\s*[-*]|\s*\d+\.)\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^(\s*[-*]|\s*\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i]);
        i++;
      }
      blocks.push(
        <ul key={blocks.length} className="my-2 space-y-1 text-[11px] leading-relaxed text-[#b2ccc7]">
          {items.map((it, ii) => {
            const checked = /^\s*[-*]\s+\[x\]\s+/i.test(it);
            const unchecked = /^\s*[-*]\s+\[\s\]\s+/.test(it);
            const numMatch = it.match(/^\s*(\d+\.)\s+(.*)$/);
            const content = it
              .replace(/^\s*[-*]\s+\[[x\s]\]\s+/i, "")
              .replace(/^\s*[-*]\s+/, "")
              .replace(/^\s*\d+\.\s+/, "");
            return (
              <li key={ii} className="flex items-start gap-2">
                <span
                  className="mt-0.5 shrink-0 text-[10px]"
                  style={{
                    color: checked ? "#7fbfa8" : unchecked ? "#5f7a78" : "#7ed6c8",
                  }}
                >
                  {checked ? "☑" : unchecked ? "☐" : numMatch ? numMatch[1] : "▸"}
                </span>
                <span>{renderInline(content, onJump)}</span>
              </li>
            );
          })}
        </ul>
      );
      continue;
    }
    // Paragraph
    const pBuf: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith("#") &&
      !lines[i].startsWith("> ") &&
      !lines[i].trim().startsWith("```") &&
      !/^(\s*[-*]|\s*\d+\.)\s+/.test(lines[i]) &&
      !(lines[i].includes("|") && i + 1 < lines.length && /^\|?[\s\-:|]+\|/.test(lines[i + 1]))
    ) {
      pBuf.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={blocks.length} className="my-2 text-[11px] leading-relaxed text-[#b2ccc7]">
        {renderInline(pBuf.join(" "), onJump)}
      </p>
    );
  }

  return <div className="vault-prose">{blocks}</div>;
}

export function VaultBrowser({ onClose }: { onClose: () => void }) {
  const [active, setActive] = useState<string>(VAULT_FILES[0].id);
  const [query, setQuery] = useState("");
  const isValidator = active === "TOOL_VALIDATOR";

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return VAULT_FILES;
    return VAULT_FILES.filter(
      (f) => f.title.toLowerCase().includes(q) || vaultDoc(f.id).toLowerCase().includes(q)
    );
  }, [query]);

  const parsed = useMemo(() => parseVaultNote(vaultDoc(active)), [active]);
  const backlinks = useMemo(() => {
    if (isValidator) return [];
    return VAULT_FILES.filter((f) => f.id !== active && vaultDoc(f.id).includes(`[[${active}]]`));
  }, [active, isValidator]);

  const rules = useMemo(() => validateShipDetailed(), []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 fade">
      <div className="panel-solid flex h-full max-h-[90vh] w-full max-w-5xl flex-col">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-2.5">
          <div>
            <div className="font-display text-lg tracking-[0.24em] text-[#e2dcd0]">
              OBSIDIAN DESIGN VAULT & HULL TOOLING
            </div>
            <div className="text-[8.5px] tracking-[0.2em] text-[#5f7a78]">
              INTERLINKED WIKILINKS · YAML FRONTMATTER · 10-RULE HULL VALIDATOR
            </div>
          </div>
          <button onClick={onClose} className="btn">
            CLOSE ✕
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          <div className="scroll-thin w-56 shrink-0 overflow-y-auto border-r border-[var(--line)] p-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search vault…"
              className="mb-2 w-full border border-[var(--line)] bg-black/40 px-2 py-1 text-[10px] text-[#d8d2c2] placeholder-[#4f6663] outline-none focus:border-[#7ed6c8]/60"
            />
            <div className="mb-1 px-1 text-[8px] tracking-[0.2em] text-[#4f6663]">
              KNOWLEDGE VAULT
            </div>
            {filteredFiles.map((f) => (
              <button
                key={f.id}
                onClick={() => setActive(f.id)}
                className={`mb-1 block w-full cursor-pointer px-2 py-1.5 text-left text-[10px] transition-colors ${
                  active === f.id
                    ? "border-l-2 border-[#7ed6c8] bg-[#7ed6c8]/12 text-[#d8f5ee]"
                    : "text-[#7f9a96] hover:bg-white/5"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="truncate">{f.title}</span>
                  <span className="ml-1 text-[7px] text-[#4f6663]">{f.tag}</span>
                </div>
                <div className="text-[7.5px] text-[#4f6663]">{f.id}.md</div>
              </button>
            ))}

            <div className="mb-1 mt-3 border-t border-[var(--line)] px-1 pt-2 text-[8px] tracking-[0.2em] text-[#4f6663]">
              ENGINE TOOLING
            </div>
            <button
              onClick={() => setActive("TOOL_VALIDATOR")}
              className={`block w-full cursor-pointer px-2 py-2 text-left text-[10px] transition-colors ${
                isValidator
                  ? "border-l-2 border-[#d6a44a] bg-[#d6a44a]/15 text-[#e8c98a]"
                  : "text-[#d6a44a]/80 hover:bg-white/5"
              }`}
            >
              <div className="flex items-center justify-between">
                <span>Hull Validator</span>
                <span className="text-[7px]">TOOL</span>
              </div>
              <div className="text-[8px] text-[#5f7a78]">
                {rules.filter((r) => r.ok).length}/{rules.length} RULES PASSING
              </div>
            </button>
          </div>

          <div className="scroll-thin min-w-0 flex-1 overflow-y-auto p-5">
            {isValidator ? (
              <HullValidatorView
                rules={rules}
                onJumpDoc={() => setActive("05_Ship_Map_&_Tooling")}
              />
            ) : (
              <div>
                {Object.keys(parsed.meta).length > 0 && (
                  <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-[var(--line)] pb-3">
                    {parsed.meta.type && (
                      <span className="chip border-[#7ed6c8]/35 text-[#7ed6c8]">
                        {parsed.meta.type}
                      </span>
                    )}
                    {parsed.meta.status && (
                      <span className="chip border-[#d6a44a]/35 text-[#e8c98a]">
                        {parsed.meta.status}
                      </span>
                    )}
                    {parsed.meta.milestone && (
                      <span className="chip border-white/15 text-[#a9c4bf]">
                        M{parsed.meta.milestone}
                      </span>
                    )}
                    {parsed.meta.tags && (
                      <span className="text-[8.5px] text-[#5f7a78]">{parsed.meta.tags}</span>
                    )}
                  </div>
                )}
                <VaultMarkdown body={parsed.body} onJump={setActive} />
                {backlinks.length > 0 && (
                  <div className="mt-6 border-t border-[var(--line)] pt-3">
                    <div className="mb-2 text-[8.5px] tracking-[0.22em] text-[#5f7a78]">
                      BACKLINKS · REFERENCED BY ({backlinks.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {backlinks.map((b) => (
                        <button key={b.id} onClick={() => setActive(b.id)} className="btn">
                          {b.id}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function HullValidatorView({
  rules,
  onJumpDoc,
}: {
  rules: ReturnType<typeof validateShipDetailed>;
  onJumpDoc: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const cellColor = (ch: string) => {
    switch (ch) {
      case "#":
        return "#36464a";
      case "+":
        return "#d6a44a";
      case "B":
        return "#6ec2d6";
      case "M":
        return "#7fbfa8";
      case "E":
        return "#d69a5a";
      case "Q":
        return "#b98ad6";
      case "C":
        return "#c8b98f";
      case "A":
        return "#e06a5a";
      default:
        return "#6f8b87";
    }
  };
  const copyJson = () => {
    try {
      void navigator.clipboard.writeText(exportBlueprintJson());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
        <div>
          <div className="font-display text-xl tracking-[0.18em] text-[#e6e0d0]">
            PALE HORSE MK.II · HULL VALIDATOR
          </div>
          <div className="text-[9px] tracking-[0.16em] text-[#5f7a78]">
            {ROOMS.length} SEALED COMPARTMENTS · {DOORS.length} HATCHES · {PROPS.length} FIXTURES
          </div>
        </div>
        <div className="flex gap-1.5">
          <button onClick={copyJson} className="btn btn-amber">
            {copied ? "COPIED JSON ✓" : "COPY BLUEPRINT JSON"}
          </button>
          <button onClick={onJumpDoc} className="btn">
            05_Ship_Map_&_Tooling
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rules.map((r) => (
          <div
            key={r.id}
            className="border px-3 py-2"
            style={{
              borderColor: r.ok ? "rgba(127,191,168,0.35)" : "rgba(192,90,74,0.6)",
              background: r.ok ? "rgba(127,191,168,0.05)" : "rgba(192,90,74,0.1)",
            }}
          >
            <div className="flex items-center justify-between text-[9.5px]">
              <span className="font-semibold text-[#d8d2c2]">{r.name}</span>
              <span style={{ color: r.ok ? "#7fbfa8" : "#e08a7a" }}>
                {r.ok ? "PASS" : "FAIL"}
              </span>
            </div>
            <div className="mt-0.5 text-[8.5px] text-[#7f9a96]">{r.detail}</div>
          </div>
        ))}
      </div>

      <div className="border border-[var(--line)] bg-[#05090b] p-3">
        <div className="mb-2 flex items-center justify-between text-[8.5px] tracking-[0.2em] text-[#7f9a96]">
          <span>ENCLOSED ASCII TOPOLOGY (30 × 20)</span>
          <span># HULL · + HATCH · B/M/E/Q/C/A SECTORS</span>
        </div>
        <pre className="overflow-x-auto font-mono text-[11px] leading-[1.25] tracking-[0.18em]">
          {MAP_ROWS.map((row, y) => (
            <div key={y}>
              {row.split("").map((ch, x) => (
                <span key={x} style={{ color: cellColor(ch) }}>
                  {ch}
                </span>
              ))}
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
}

// ─── universal SS13 Examine modal (all mutations routed through engine.ts) ───
export function ExaminePanel({
  game,
  target,
  onClose,
}: {
  game: Game;
  target: ExamineTarget;
  onClose: () => void;
}) {
  const [, bump] = useState(0);
  const report = examineAny(game, target);
  const p = getPlayer(game);
  if (!report) return null;

  const act = (id: string) => {
    if (!p) return;
    if (id === "bandage_ally" && target.kind === "entity") {
      useBandage(game, target.id);
    } else if (id === "drag" && target.kind === "entity") {
      if (startDrag(game, target.id)) {
        onClose();
        return;
      }
    } else if (id === "restrain" && target.kind === "entity") {
      if (doRestrain(game, target.id)) {
        onClose();
        return;
      }
    } else if (id === "eject") {
      doEject(game);
      onClose();
      return;
    } else if (id === "abort_airlock") {
      abortAirlock(game);
    } else if (id === "harvest" && target.kind === "entity") {
      harvest(game, target.id);
    } else if (id.startsWith("install:")) {
      installCyber(game, id.split(":")[1] as CyberId);
    } else if (id === "service_prop" && target.kind === "prop") {
      const pr = PROPS.find((x) => x.id === target.id);
      if (pr && interactProp(game, p, pr) === "channel") {
        onClose();
        return;
      }
    } else if (id === "barricade_door" && target.kind === "door") {
      const d = DOORS.find((x) => x.id === target.id);
      if (d && toggleDoorBarricade(game, p, d) === "channel") {
        onClose();
        return;
      }
    }
    bump((n) => n + 1);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4 fade">
      <div className="panel-solid w-full max-w-xl">
        <div className="flex items-start justify-between border-b border-[var(--line)] px-4 py-3">
          <div>
            <div className="text-[8.5px] tracking-[0.28em] text-[#c84b44]">
              FORENSIC EXAMINE · {report.title}
            </div>
            <div className="font-display text-2xl tracking-[0.12em] text-[#ece6d8]">
              {report.subject}
            </div>
            <div className="text-[9px] tracking-[0.16em] text-[#5f7a78]">
              {report.role} · {report.status}
            </div>
          </div>
          <button onClick={onClose} className="btn">
            CLOSE ✕
          </button>
        </div>
        <div className="scroll-thin max-h-[62vh] overflow-y-auto p-4">
          <div className="mb-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {report.vitals.map((v) => (
              <div key={v.label} className="border border-[var(--line)] px-1.5 py-1">
                <div className="text-[7px] tracking-[0.14em] text-[#5f7a78]">{v.label}</div>
                <div
                  className="text-[12px] font-semibold"
                  style={{
                    color:
                      v.tone === "good" ? "#7fbfa8" : v.tone === "warn" ? "#d6b46a" : "#c05a4a",
                  }}
                >
                  {v.value}
                </div>
              </div>
            ))}
          </div>
          <div className="mb-3 space-y-1.5">
            {report.body.map((b, i) => (
              <p key={i} className="text-[10.5px] leading-relaxed text-[#a9c4bf]">
                {b}
              </p>
            ))}
          </div>
          <div className="mb-3 border-t border-[var(--line)] pt-2">
            <div className="mb-1 text-[8.5px] tracking-[0.22em] text-[#7f9a96]">
              CYBERWARE / HARDWARE TELEMETRY
            </div>
            {report.implants.map((im, i) => (
              <div key={i} className="text-[9.5px] text-[#c9a6e0]">
                ▸ {im}
              </div>
            ))}
          </div>
          <div className="border-l-2 border-[#d6a44a]/60 bg-[#d6a44a]/6 px-2.5 py-1.5">
            <div className="text-[7.5px] tracking-[0.22em] text-[#d6a44a]">ASSESSMENT</div>
            <div className="text-[10.5px] text-[#e8dcc0]">{report.assessment}</div>
          </div>
        </div>
        {report.actions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-t border-[var(--line)] px-4 py-3">
            {report.actions.map((a) => (
              <button
                key={a.id}
                disabled={!a.enabled}
                onClick={() => act(a.id)}
                className={`btn ${
                  a.id === "harvest" || a.id.startsWith("install:")
                    ? "btn-amber"
                    : a.id === "eject" || a.id === "abort_airlock"
                      ? "btn-rust"
                      : ""
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── pause menu with live sandbox mutators ───────────────────────────────────
export function PauseMenu({
  game,
  muted,
  onToggleMute,
  onMutateConfig,
  onResume,
  onRestart,
  onQuit,
  onVault,
}: {
  game: Game;
  muted: boolean;
  onToggleMute: () => void;
  onMutateConfig: (c: GameOptions) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onVault: () => void;
}) {
  const p = getPlayer(game);
  const patch = (partial: Partial<GameOptions>) => {
    const next = { ...game.config, ...partial };
    game.config = next;
    onMutateConfig(next);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4 fade">
      <div className="panel-solid w-full max-w-lg">
        <div className="border-b border-[var(--line)] px-4 py-3">
          <div className="font-display text-2xl tracking-[0.24em] text-[#e2dcd0]">SHIFT MENU</div>
          <div className="text-[9px] tracking-[0.2em] text-[#5f7a78]">
            {p?.name ?? "UNKNOWN"} · {formatTime(game.time)} ELAPSED · HULL {game.ship.integrity}%
          </div>
        </div>

        <div className="space-y-3 p-4">
          <button onClick={onResume} className="btn w-full py-2.5">
            RESUME SHIFT
          </button>
          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 4].map((s) => (
              <button
                key={s}
                onClick={() => {
                  setSpeed(game, s);
                  onResume();
                }}
                className={`btn py-2 ${game.speed === s ? "border-[#7ed6c8]/60" : ""}`}
              >
                {s}×
              </button>
            ))}
            <button onClick={onToggleMute} className="btn py-2">
              {muted ? "UNMUTE" : "MUTE"}
            </button>
          </div>

          <div className="space-y-2.5 border border-[var(--line)] bg-black/30 p-3">
            <div className="text-[8.5px] tracking-[0.22em] text-[#7ed6c8]">
              LIVE SANDBOX MUTATORS
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Slider
                label="THREAT AGGRESSION"
                value={game.config.aggression}
                min={0.4}
                max={2}
                step={0.1}
                onChange={(v) => patch({ aggression: v })}
                fmt={(v) => `${v.toFixed(1)}×`}
              />
              <Slider
                label="MUTATION / DECAY"
                value={game.config.mutation}
                min={0}
                max={2}
                step={0.1}
                onChange={(v) => patch({ mutation: v })}
                fmt={(v) => `${v.toFixed(1)}×`}
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                onClick={() => patch({ darkness: !game.config.darkness })}
                className={`btn py-1.5 ${
                  game.config.darkness ? "border-[#7ed6c8]/60 text-[#d8f5ee]" : ""
                }`}
              >
                {game.config.darkness ? "◉ DARKNESS: ON" : "○ DARKNESS: OFF"}
              </button>
              <button
                onClick={() => patch({ adaptiveLearning: !game.config.adaptiveLearning })}
                className={`btn py-1.5 ${
                  game.config.adaptiveLearning ? "border-[#d6a44a]/60 text-[#e8c98a]" : ""
                }`}
              >
                {game.config.adaptiveLearning ? "◉ ADAPTIVE AI: ON" : "○ ADAPTIVE AI: OFF"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button onClick={onVault} className="btn py-2">
              VAULT & MAP
            </button>
            <button onClick={onRestart} className="btn py-2">
              RESTART
            </button>
            <button onClick={onQuit} className="btn btn-rust py-2">
              ABANDON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ending modal ────────────────────────────────────────────────────────────
export function EndingModal({
  game,
  onContinue,
  onRestart,
  onEnd,
}: {
  game: Game;
  onContinue: () => void;
  onRestart: () => void;
  onEnd: () => void;
}) {
  const e = game.ending;
  if (!e) return null;
  const crewTotal = game.entities.filter((x) => x.faction === "crew").length;
  const crewAlive = game.entities.filter((x) => x.faction === "crew" && !x.dead).length;
  const stats = [
    ["SHIFT TIME", formatTime(game.time)],
    ["CREW ALIVE", `${crewAlive}/${crewTotal}`],
    ["GRAB / THROW / SHOVE", `${game.stats.grabs} / ${game.stats.throws} / ${game.stats.shoves}`],
    ["SHOTS / HITS", `${game.stats.shotsFired} / ${game.stats.hits}`],
    ["BARRICADES", `${game.stats.barricadesBuilt} / ${game.stats.barricadesBreached} BRK`],
    ["EJECTIONS", `${game.stats.ejects}`],
    ["REPAIRS", `${game.stats.repairs}`],
    ["IMPLANTS", `${game.stats.implantsInstalled}`],
  ];
  const fatal = e.kind === "death" || e.kind === "unit_terminated";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/86 p-4 fade">
      <div className="panel-solid w-full max-w-2xl">
        <div className="relative overflow-hidden border-b border-[var(--line)] px-5 py-6">
          <div
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{
              background: fatal
                ? "radial-gradient(ellipse at 50% 0%, rgba(200,75,68,0.55), transparent 70%)"
                : "radial-gradient(ellipse at 50% 0%, rgba(126,214,200,0.38), transparent 70%)",
            }}
          />
          <div className="relative">
            <div className="text-[8.5px] tracking-[0.34em] text-[#7f9a96]">
              SHIFT LOGGED · {e.kind.replace(/_/g, " ").toUpperCase()}
            </div>
            <h2
              className="font-display mt-1 text-4xl font-semibold tracking-[0.12em]"
              style={{ color: fatal ? "#e08a7a" : "#d8f5ee" }}
            >
              {e.title}
            </h2>
            <div className="mt-1 text-[11px] tracking-[0.12em] text-[#8fb6b0]">{e.subtitle}</div>
          </div>
        </div>
        <div className="p-5">
          <p className="mb-4 text-[11px] leading-relaxed text-[#a9c4bf]">{e.body}</p>
          <div className="mb-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {stats.map(([k, v]) => (
              <div key={k} className="border border-[var(--line)] px-2 py-1.5">
                <div className="text-[7px] tracking-[0.14em] text-[#5f7a78]">{k}</div>
                <div className="text-[11px] tabular-nums text-[#d8d2c2]">{v}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {e.canContinue && (
              <button onClick={onContinue} className="btn btn-amber flex-1 py-2.5">
                KEEP PLAYING · ENDLESS
              </button>
            )}
            <button onClick={onRestart} className="btn flex-1 py-2.5">
              NEW SHIFT
            </button>
            <button onClick={onEnd} className="btn flex-1 py-2.5">
              TITLE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
