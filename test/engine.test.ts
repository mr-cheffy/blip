import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flush, installMockAudio, type MockAudioContext } from "./mock-audio";

type Cues = typeof import("../src/index").default;

let audio: MockAudioContext[];
let cues: Cues;

async function load(state: AudioContextState = "running"): Promise<void> {
  vi.resetModules();
  audio = installMockAudio(state);
  cues = (await import("../src/index")).default;
  cues.configure({ variation: 0 });
}

beforeEach(() => load());
afterEach(() => {
  vi.restoreAllMocks();
});

const ctx = () => audio[0]!;

describe("play", () => {
  it("plays a preset by name", () => {
    expect(cues.play("blip")).toBe(true);
    expect(ctx().oscillators).toHaveLength(1);
    const osc = ctx().oscillators[0]!;
    expect(osc.type).toBe("sine");
    expect(osc.frequency.find("setValueAtTime")?.args[0]).toBe(950);
    expect(osc.frequency.find("exponentialRampToValueAtTime")?.args[0]).toBe(
      1250,
    );
    expect(osc.startedAt).toBe(0);
    expect(osc.stoppedAt).toBeGreaterThan(0.07);
  });

  it("applies an attack/decay envelope to each layer", () => {
    cues.play("blip");
    // gains[0] is the master gain; gains[1] is the layer envelope.
    const envelope = ctx().gains[1]!;
    expect(envelope.gain.find("setValueAtTime")?.args[0]).toBe(0);
    expect(envelope.gain.find("linearRampToValueAtTime")?.args[0]).toBeCloseTo(
      0.15,
    );
    expect(
      envelope.gain.find("exponentialRampToValueAtTime")?.args[0],
    ).toBeCloseTo(0.0001);
  });

  it("plays an inline spec without registering it", () => {
    expect(cues.play({ type: "square", freq: 300, duration: 0.1 })).toBe(true);
    const osc = ctx().oscillators[0]!;
    expect(osc.type).toBe("square");
    expect(osc.frequency.find("setValueAtTime")?.args[0]).toBe(300);
  });

  it("warns once for unknown sound names and returns false", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(cues.play("nope")).toBe(false);
    expect(cues.play("nope")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(audio).toHaveLength(0);
  });

  it("plays custom sounds registered with define()", () => {
    cues.define("laser", {
      type: "sawtooth",
      freq: 1200,
      freqEnd: 100,
      duration: 0.2,
    });
    expect(cues.play("laser")).toBe(true);
    expect(ctx().oscillators[0]!.type).toBe("sawtooth");
  });

  it("sequences multi-layer sounds with per-layer delay", () => {
    cues.play("success");
    expect(ctx().oscillators).toHaveLength(2);
    expect(ctx().oscillators[0]!.startedAt).toBe(0);
    expect(ctx().oscillators[1]!.startedAt).toBeCloseTo(0.09);
  });

  it("routes noise layers through a buffer source and filter", () => {
    cues.play("click");
    expect(ctx().oscillators).toHaveLength(1);
    expect(ctx().bufferSources).toHaveLength(1);
    const noise = ctx().bufferSources[0]!;
    expect(noise.buffer).toBeTruthy();
    const filter = ctx().filters[0]!;
    expect(noise.connections[0]).toBe(filter);
    expect(filter.type).toBe("highpass");
    expect(filter.frequency.value).toBe(4000);
  });

  it("scales pitch with the rate option", () => {
    cues.play("blip", { rate: 2 });
    expect(
      ctx().oscillators[0]!.frequency.find("setValueAtTime")?.args[0],
    ).toBe(1900);
  });

  it("scales gain with the volume option", () => {
    cues.play("blip", { volume: 0.5 });
    const envelope = ctx().gains[1]!;
    expect(envelope.gain.find("linearRampToValueAtTime")?.args[0]).toBeCloseTo(
      0.075,
    );
  });

  it("applies pitch variation from configure()", () => {
    cues.configure({ variation: 0.5 });
    vi.spyOn(Math, "random").mockReturnValue(1); // humanize factor = 1.5
    cues.play({ type: "sine", freq: 1000 });
    expect(
      ctx().oscillators[0]!.frequency.find("setValueAtTime")?.args[0],
    ).toBeCloseTo(1500);
  });

  it("returns false without throwing when Web Audio is unavailable", () => {
    delete (window as unknown as { AudioContext?: unknown }).AudioContext;
    expect(cues.play("blip")).toBe(false);
  });
});

describe("volume and mute", () => {
  it("initializes the master gain from setVolume() calls made before first play", () => {
    cues.setVolume(0.4);
    cues.play("blip");
    expect(ctx().gains[0]!.gain.value).toBe(0.4);
  });

  it("clamps volume to 0..1", () => {
    cues.setVolume(2);
    expect(cues.getVolume()).toBe(1);
    cues.setVolume(-1);
    expect(cues.getVolume()).toBe(0);
  });

  it("ramps the master gain when volume changes after first play", () => {
    cues.play("blip");
    cues.setVolume(0.25);
    const master = ctx().gains[0]!;
    expect(master.gain.find("setTargetAtTime")?.args[0]).toBe(0.25);
  });

  it("mute() blocks playback entirely, unmute() restores it", () => {
    cues.play("blip");
    expect(cues.isMuted()).toBe(false);
    cues.mute();
    expect(cues.isMuted()).toBe(true);
    expect(cues.play("blip")).toBe(false);
    expect(ctx().oscillators).toHaveLength(1);
    cues.unmute();
    expect(cues.play("blip")).toBe(true);
    expect(ctx().oscillators).toHaveLength(2);
  });
});

describe("autoplay policy", () => {
  it("defers a sound requested while suspended until resume() settles", async () => {
    await load("suspended");
    expect(cues.play("blip")).toBe(true);
    expect(ctx().oscillators).toHaveLength(0);
    await flush();
    expect(ctx().oscillators).toHaveLength(1);
  });

  it("plays only the most recent sound queued while suspended", async () => {
    await load("suspended");
    cues.play("blip");
    cues.play("pop");
    await flush();
    expect(ctx().oscillators).toHaveLength(1);
    // pop starts at 880Hz, blip at 950Hz — the survivor must be pop.
    expect(
      ctx().oscillators[0]!.frequency.find("setValueAtTime")?.args[0],
    ).toBe(880);
  });
});
