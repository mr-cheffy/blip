import { playSpec } from "./engine";
import { getSound } from "./presets";
import type { PlayOptions, SoundSpec } from "./types";

const warned = new Set<string>();

/**
 * Play a sound by registered name or as an inline spec.
 * Returns `false` if the name is unknown, the engine is muted, or Web Audio
 * is unavailable.
 */
export function play(sound: string | SoundSpec, opts?: PlayOptions): boolean {
  if (typeof sound === "string") {
    const spec = getSound(sound);
    if (!spec) {
      if (!warned.has(sound)) {
        warned.add(sound);
        console.warn(
          `[cues] unknown sound "${sound}" — register it with cues.define()`,
        );
      }
      return false;
    }
    return playSpec(spec, opts);
  }
  return playSpec(sound, opts);
}
