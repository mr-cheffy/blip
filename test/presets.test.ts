import { beforeEach, describe, expect, it, vi } from "vitest";

type CuesModule = typeof import("../src/index");

let mod: CuesModule;

beforeEach(async () => {
  vi.resetModules();
  mod = await import("../src/index");
});

const BUILT_INS = [
  "hover",
  "blip",
  "click",
  "tap",
  "pop",
  "pluck",
  "toggle-on",
  "toggle-off",
  "success",
  "error",
  "send",
  "notify",
];

describe("presets", () => {
  it("ships all documented built-ins", () => {
    const names = mod.sounds();
    for (const name of BUILT_INS) expect(names).toContain(name);
  });

  it("every built-in resolves to a spec", () => {
    for (const name of BUILT_INS) expect(mod.getSound(name)).toBeTruthy();
  });

  it("define() can override a built-in", () => {
    const custom = { freq: 111 };
    mod.define("click", custom);
    expect(mod.getSound("click")).toBe(custom);
  });

  it("define() registers new names discoverable via sounds()", () => {
    mod.define("boop", { freq: 250 });
    expect(mod.sounds()).toContain("boop");
  });
});
