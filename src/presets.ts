import type { SoundSpec } from "./types";

const registry = new Map<string, SoundSpec>();

/**
 * Register a named sound. Reuse a built-in name to replace it — defining
 * `'click'` restyles every `data-cue-click` on the page at once.
 */
export function define(name: string, spec: SoundSpec): void {
  registry.set(name, spec);
}

/** Look up a registered sound spec by name. */
export function getSound(name: string): SoundSpec | undefined {
  return registry.get(name);
}

/** Names of every registered sound, built-ins included. */
export function sounds(): string[] {
  return [...registry.keys()];
}

define("hover", {
  type: "sine",
  freq: 600,
  freqEnd: 720,
  duration: 0.05,
  volume: 0.06,
});

define("blip", {
  type: "sine",
  freq: 950,
  freqEnd: 1250,
  duration: 0.07,
  volume: 0.15,
});

define("click", [
  { type: "triangle", freq: 1800, duration: 0.035, volume: 0.2 },
  {
    type: "noise",
    duration: 0.02,
    volume: 0.08,
    filter: { type: "highpass", freq: 4000 },
  },
]);

define("tap", [
  { type: "triangle", freq: 900, duration: 0.04, volume: 0.18 },
  {
    type: "noise",
    duration: 0.015,
    volume: 0.05,
    filter: { type: "highpass", freq: 2500 },
  },
]);

define("pop", {
  type: "sine",
  freq: 880,
  freqEnd: 220,
  duration: 0.09,
  volume: 0.25,
});

define("pluck", {
  type: "triangle",
  freq: 660,
  duration: 0.15,
  volume: 0.2,
  filter: { type: "lowpass", freq: 2200 },
});

define("toggle-on", [
  { type: "sine", freq: 523.25, duration: 0.06, volume: 0.15 },
  { type: "sine", freq: 783.99, duration: 0.08, volume: 0.15, delay: 0.06 },
]);

define("toggle-off", [
  { type: "sine", freq: 783.99, duration: 0.06, volume: 0.15 },
  { type: "sine", freq: 523.25, duration: 0.08, volume: 0.15, delay: 0.06 },
]);

define("success", [
  { type: "sine", freq: 659.25, duration: 0.09, volume: 0.15 },
  { type: "sine", freq: 880, duration: 0.18, volume: 0.15, delay: 0.09 },
]);

define("error", [
  {
    type: "sawtooth",
    freq: 220,
    duration: 0.09,
    volume: 0.12,
    filter: { type: "lowpass", freq: 900 },
  },
  {
    type: "sawtooth",
    freq: 174.61,
    duration: 0.14,
    volume: 0.12,
    delay: 0.1,
    filter: { type: "lowpass", freq: 800 },
  },
]);

define("send", [
  { type: "sine", freq: 400, freqEnd: 1300, duration: 0.16, volume: 0.12 },
  {
    type: "noise",
    duration: 0.12,
    volume: 0.04,
    filter: { type: "bandpass", freq: 2000, q: 1 },
  },
]);

define("notify", [
  { type: "sine", freq: 784, duration: 0.1, volume: 0.15 },
  { type: "sine", freq: 1175, duration: 0.25, volume: 0.13, delay: 0.1 },
]);
