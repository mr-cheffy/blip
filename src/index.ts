export type {
  AutoOptions,
  CuesConfig,
  FilterSpec,
  Layer,
  PlayOptions,
  SoundSpec,
  WaveType,
} from "./types";

export { play } from "./play";
export { define, getSound, sounds } from "./presets";
export { auto, stop } from "./dom";
export {
  configure,
  getVolume,
  isMuted,
  mute,
  setVolume,
  unmute,
} from "./engine";

import { auto, stop } from "./dom";
import {
  configure,
  getVolume,
  isMuted,
  mute,
  setVolume,
  unmute,
} from "./engine";
import { play } from "./play";
import { define, getSound, sounds } from "./presets";

const cues = {
  play,
  define,
  getSound,
  sounds,
  auto,
  stop,
  configure,
  setVolume,
  getVolume,
  mute,
  unmute,
  isMuted,
};

export default cues;

if (
  typeof document !== "undefined" &&
  document.currentScript?.hasAttribute("data-auto")
) {
  auto();
}
