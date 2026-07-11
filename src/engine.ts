import type { CuesConfig, Layer, PlayOptions, SoundSpec } from "./types";

const LAYER_DEFAULTS = {
  type: "sine",
  freq: 880,
  duration: 0.08,
  delay: 0,
  attack: 0.001,
  volume: 0.2,
  detune: 0,
} as const;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

let volume = 1;
let muted = false;
let variation = 0.04;

/**
 * Only the most recent sound requested while the context is still locked by
 * the browser's autoplay policy gets played once it unlocks — otherwise every
 * hover queued before the first user gesture would burst out at once.
 */
let resumeSeq = 0;

function getContext(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 8;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.1;
  master = ctx.createGain();
  master.gain.value = muted ? 0 : volume;
  master.connect(limiter);
  limiter.connect(ctx.destination);
  return ctx;
}

let unlockInstalled = false;

/**
 * Install one-time listeners that resume the AudioContext on the first user
 * gesture, so sounds can start from the very interaction that unlocks audio.
 * Safe to call repeatedly; no-op outside the browser.
 */
export function installUnlock(): void {
  if (unlockInstalled || typeof document === "undefined") return;
  unlockInstalled = true;
  const events = ["pointerdown", "touchend", "keydown"];
  const resume = () => {
    const c = getContext();
    if (!c) return;
    if (c.state === "suspended") void c.resume().catch(() => {});
    if (c.state === "running") {
      for (const e of events) document.removeEventListener(e, resume, true);
    }
  };
  for (const e of events) {
    document.addEventListener(e, resume, { capture: true, passive: true });
  }
}

function getNoiseBuffer(c: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const length = Math.ceil(c.sampleRate * 0.5);
  noiseBuffer = c.createBuffer(1, length, c.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

/**
 * Play a resolved sound spec. Returns `false` when nothing could be scheduled
 * (muted, no Web Audio support, or a non-browser environment).
 */
export function playSpec(spec: SoundSpec, opts: PlayOptions = {}): boolean {
  if (muted) return false;
  const c = getContext();
  if (!c || !master) return false;
  installUnlock();
  if (c.state !== "running") {
    const seq = ++resumeSeq;
    void c
      .resume()
      .then(() => {
        if (seq === resumeSeq && c.state === "running") schedule(c, spec, opts);
      })
      .catch(() => {});
    return true;
  }
  // A normally-played sound also invalidates anything still queued behind
  // resume(): a pre-unlock hover must not pop out after this newer sound.
  resumeSeq++;
  schedule(c, spec, opts);
  return true;
}

function schedule(c: AudioContext, spec: SoundSpec, opts: PlayOptions): void {
  const layers = Array.isArray(spec) ? spec : [spec];
  const t0 = c.currentTime;
  // One humanization factor per play so multi-note sounds stay in tune with themselves.
  const humanize = variation > 0 ? 1 + (Math.random() * 2 - 1) * variation : 1;
  for (const layer of layers) playLayer(c, layer, t0, opts, humanize);
}

function playLayer(
  c: AudioContext,
  layer: Layer,
  t0: number,
  opts: PlayOptions,
  humanize: number,
): void {
  const l = { ...LAYER_DEFAULTS, ...layer };
  const rate = (opts.rate ?? 1) * humanize;
  const duration = Math.max(0.005, l.duration);
  const start = t0 + Math.max(0, l.delay);
  const end = start + duration;

  let source: AudioScheduledSourceNode;
  if (l.type === "noise") {
    const s = c.createBufferSource();
    s.buffer = getNoiseBuffer(c);
    s.loop = true;
    source = s;
  } else {
    const o = c.createOscillator();
    o.type = l.type;
    o.frequency.setValueAtTime(Math.max(1, l.freq * rate), start);
    if (l.freqEnd != null) {
      o.frequency.exponentialRampToValueAtTime(
        Math.max(1, l.freqEnd * rate),
        end,
      );
    }
    if (l.detune) o.detune.value = l.detune;
    source = o;
  }

  const peak = Math.max(0.0001, l.volume * (opts.volume ?? 1));
  const attack = Math.min(Math.max(l.attack, 0.0005), duration / 2);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peak, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  let filter: BiquadFilterNode | null = null;
  if (l.filter) {
    filter = c.createBiquadFilter();
    filter.type = l.filter.type ?? "lowpass";
    filter.frequency.value = l.filter.freq;
    if (l.filter.q != null) filter.Q.value = l.filter.q;
    source.connect(filter);
    filter.connect(gain);
  } else {
    source.connect(gain);
  }
  gain.connect(master!);

  source.start(start);
  source.stop(end + 0.05);
  source.onended = () => {
    source.disconnect();
    filter?.disconnect();
    gain.disconnect();
  };
}

/** Set the master volume (`0..1`). Ramped briefly to avoid clicks. */
export function setVolume(v: number): void {
  volume = Math.min(1, Math.max(0, v));
  applyMasterGain(muted ? 0 : volume);
}

/** Current master volume (`0..1`). */
export function getVolume(): number {
  return volume;
}

/** Silence all sounds until `unmute()` is called. */
export function mute(): void {
  muted = true;
  applyMasterGain(0);
}

/** Re-enable sounds after `mute()`. */
export function unmute(): void {
  muted = false;
  applyMasterGain(volume);
}

/** Whether the engine is currently muted. */
export function isMuted(): boolean {
  return muted;
}

/** Adjust global settings; only the keys you pass are changed. */
export function configure(config: CuesConfig): void {
  if (config.volume != null) setVolume(config.volume);
  if (config.variation != null) variation = Math.max(0, config.variation);
}

function applyMasterGain(v: number): void {
  if (!master || !ctx) return;
  master.gain.setTargetAtTime(v, ctx.currentTime, 0.01);
}
