// ─── HOLLOW VESSEL · procedural WebAudio layer ───────────────────────────────
// Reactive reactor drone (gain + filter swell with tension), mute toggle, and
// distance-attenuated SFX flushed strictly from the simulation's sfxQueue.

import type { SfxEvent, SfxKind, Vec } from "./types";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let droneGain: GainNode | null = null;
let droneFilter: BiquadFilterNode | null = null;
let muted = false;

export function isMuted(): boolean {
  return muted;
}

export function setMuted(on: boolean) {
  muted = on;
  if (ctx && master) {
    try {
      master.gain.setTargetAtTime(muted ? 0 : 0.32, ctx.currentTime, 0.05);
    } catch {
      /* ignore */
    }
  }
}

export function toggleMuted(): boolean {
  setMuted(!muted);
  return muted;
}

export function initAudio() {
  if (typeof window === "undefined") return;
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.32;
      master.connect(ctx.destination);

      const o1 = ctx.createOscillator();
      o1.type = "sine";
      o1.frequency.value = 44;
      const o2 = ctx.createOscillator();
      o2.type = "triangle";
      o2.frequency.value = 66.2;
      const o3 = ctx.createOscillator();
      o3.type = "sawtooth";
      o3.frequency.value = 88.8;
      const o3Gain = ctx.createGain();
      o3Gain.gain.value = 0.14;

      droneFilter = ctx.createBiquadFilter();
      droneFilter.type = "lowpass";
      droneFilter.frequency.value = 160;
      droneGain = ctx.createGain();
      droneGain.gain.value = 0.03;

      o1.connect(droneFilter);
      o2.connect(droneFilter);
      o3.connect(o3Gain);
      o3Gain.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(master);
      o1.start();
      o2.start();
      o3.start();
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function setTension(t: number, active = true) {
  if (!ctx || !droneGain || !droneFilter) return;
  const clamped = Math.max(0, Math.min(1, t));
  const v = active ? 0.026 + clamped * 0.09 : 0.008;
  const freq = active ? 150 + clamped * 290 : 100;
  try {
    droneGain.gain.setTargetAtTime(v, ctx.currentTime, 0.45);
    droneFilter.frequency.setTargetAtTime(freq, ctx.currentTime, 0.45);
  } catch {
    /* ignore */
  }
}

function playNoise(duration: number, gain: number, freq: number, type: BiquadFilterType) {
  if (!ctx || !master || muted || gain <= 0.002) return;
  const now = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.3);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(now);
}

function playTone(
  freq: number,
  endFreq: number,
  duration: number,
  gain: number,
  type: OscillatorType = "sine",
  delay = 0
) {
  if (!ctx || !master || muted || gain <= 0.002) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0008, now + duration);
  osc.connect(g);
  g.connect(master);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function sfx(kind: SfxKind, scale = 1) {
  if (!ctx || !master || muted || scale <= 0.02) return;
  const s = Math.min(1.2, Math.max(0.02, scale));
  try {
    switch (kind) {
      case "shot":
        playNoise(0.24, 0.52 * s, 1700, "lowpass");
        playTone(140, 36, 0.24, 0.36 * s);
        break;
      case "dryfire":
        playTone(920, 480, 0.035, 0.1 * s, "square");
        break;
      case "hit":
        playNoise(0.13, 0.3 * s, 720, "lowpass");
        playTone(95, 42, 0.16, 0.24 * s);
        break;
      case "grab":
        playNoise(0.16, 0.24 * s, 420, "bandpass");
        playTone(165, 68, 0.18, 0.18 * s, "triangle");
        break;
      case "shove":
        playNoise(0.14, 0.22 * s, 560, "lowpass");
        playTone(120, 55, 0.12, 0.18 * s, "triangle");
        break;
      case "throw":
        playNoise(0.2, 0.24 * s, 680, "bandpass");
        playTone(190, 62, 0.2, 0.16 * s, "sine");
        break;
      case "swing":
        playNoise(0.14, 0.16 * s, 920, "bandpass");
        break;
      case "ui":
        playTone(680, 640, 0.045, 0.055 * s, "square");
        break;
      case "radio":
        playNoise(0.06, 0.07 * s, 2200, "bandpass");
        playTone(880, 820, 0.04, 0.04 * s, "sine");
        break;
      case "repair":
        playTone(320, 480, 0.12, 0.09 * s, "triangle");
        playTone(540, 640, 0.1, 0.08 * s, "triangle", 0.09);
        break;
      case "step":
        playNoise(0.05, 0.08 * s, 360, "lowpass");
        break;
      case "slam":
        playNoise(0.22, 0.34 * s, 240, "lowpass");
        playTone(88, 36, 0.22, 0.3 * s, "sawtooth");
        break;
      case "tackle":
        playNoise(0.18, 0.26 * s, 380, "lowpass");
        playTone(140, 60, 0.16, 0.22 * s, "triangle");
        break;
      case "door":
        playNoise(0.1, 0.18 * s, 300, "lowpass");
        playTone(120, 70, 0.12, 0.14 * s, "triangle");
        break;
      case "heartbeat":
        playTone(58, 34, 0.14, 0.22 * s, "sine");
        playTone(52, 30, 0.16, 0.16 * s, "sine", 0.19);
        break;
      case "alarm":
        playTone(520, 520, 0.16, 0.11 * s, "square");
        playTone(390, 390, 0.22, 0.11 * s, "square", 0.19);
        break;
      case "eject":
        playNoise(0.75, 0.34 * s, 520, "lowpass");
        playTone(74, 28, 0.85, 0.26 * s, "sawtooth");
        break;
      case "breach":
        playNoise(0.34, 0.4 * s, 620, "bandpass");
        playTone(115, 40, 0.28, 0.26 * s, "sawtooth");
        break;
      case "lure":
        playTone(1180, 740, 0.09, 0.14 * s, "triangle");
        playTone(940, 620, 0.07, 0.1 * s, "triangle", 0.095);
        break;
      case "surgery":
        playTone(420, 560, 0.18, 0.1 * s, "sine");
        playNoise(0.14, 0.1 * s, 1400, "highpass");
        break;
    }
  } catch {
    /* audio is non-critical */
  }
}

export function flushSfxQueue(queue: SfxEvent[], listener?: Vec) {
  if (queue.length === 0) return;
  const batch = queue.splice(0, queue.length);
  for (const ev of batch) {
    let atten = ev.gain ?? 1;
    if (ev.pos && listener) {
      const d = Math.hypot(ev.pos.x - listener.x, ev.pos.y - listener.y);
      atten *= Math.max(0, 1 - d / 18);
    }
    if (atten > 0.03) sfx(ev.kind, atten);
  }
}
