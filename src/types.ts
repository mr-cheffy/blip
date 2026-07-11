/** Waveform of a layer. `'noise'` plays a white-noise burst instead of an oscillator. */
export type WaveType = "sine" | "square" | "triangle" | "sawtooth" | "noise";

/** A biquad filter applied to a single layer. */
export interface FilterSpec {
  /** Filter type. Default `'lowpass'`. */
  type?: BiquadFilterType;
  /** Cutoff / center frequency in Hz. */
  freq: number;
  /** Resonance (Q factor). */
  q?: number;
}

/**
 * One layer of a sound: a single oscillator (or noise burst) with its own
 * envelope. Sounds are one layer or an array of layers played together —
 * use `delay` to sequence layers into little melodies.
 */
export interface Layer {
  /** Waveform. Default `'sine'`. */
  type?: WaveType;
  /** Start frequency in Hz. Ignored for `'noise'`. Default `880`. */
  freq?: number;
  /** If set, the pitch glides from `freq` to `freqEnd` over the layer's duration. */
  freqEnd?: number;
  /** Length of the layer in seconds. Default `0.08`. */
  duration?: number;
  /** Offset from the start of the sound in seconds, for sequencing layers. Default `0`. */
  delay?: number;
  /** Attack time in seconds (linear ramp to peak). Default `0.001`. */
  attack?: number;
  /** Peak gain of this layer, `0..1`. Default `0.2`. */
  volume?: number;
  /** Detune in cents. Default `0`. */
  detune?: number;
  /** Optional filter applied to this layer. */
  filter?: FilterSpec;
}

/** A sound: a single layer or several layers mixed/sequenced together. */
export type SoundSpec = Layer | Layer[];

/** Per-play overrides for {@link play}. */
export interface PlayOptions {
  /** Volume multiplier applied on top of each layer's own volume. */
  volume?: number;
  /** Pitch multiplier applied to `freq`/`freqEnd` (e.g. `2` = one octave up). */
  rate?: number;
}

/** Global engine configuration, see `configure()`. */
export interface CuesConfig {
  /** Master volume, `0..1`. Default `1`. */
  volume?: number;
  /**
   * Random pitch humanization applied per play, as a fraction
   * (e.g. `0.04` = up to ±4% pitch drift so repeated sounds feel organic).
   * Set `0` for perfectly deterministic pitches. Default `0.04`.
   */
  variation?: number;
}

/** Options for `auto()`, the attribute-driven DOM binding. */
export interface AutoOptions {
  /** Where to listen for events. Default `document`. */
  root?: Document | ShadowRoot | Element;
  /**
   * Default minimum milliseconds between plays per element and event kind.
   * Overridable per element with `data-cue-cooldown`. Default `50`.
   */
  cooldown?: number;
}
