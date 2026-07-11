import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMockAudio, type MockAudioContext } from "./mock-audio";

type Cues = typeof import("../src/index").default;

let audio: MockAudioContext[];
let cues: Cues;

beforeEach(async () => {
  // Each test imports a fresh module instance, and each instance parks
  // one-shot unlock listeners on the shared document. Fire the unlock events
  // so listeners leaked by previous instances remove themselves before we
  // install a fresh mock — otherwise the first stale listener would create
  // the audio[0] context and the current test's sounds would land elsewhere.
  document.dispatchEvent(new Event("pointerdown"));
  vi.resetModules();
  audio = installMockAudio();
  cues = (await import("../src/index")).default;
  cues.configure({ variation: 0 });
  cues.auto();
});

afterEach(() => {
  cues.stop();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const ctx = () => audio[0]!;
const oscCount = () => (audio.length ? ctx().oscillators.length : 0);

function mount(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
}

function click(el: Element): void {
  el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

function hover(el: Element, from: Element | null = document.body): void {
  el.dispatchEvent(
    new MouseEvent("pointerover", { bubbles: true, relatedTarget: from }),
  );
}

describe("data-cue-click", () => {
  it("plays the named sound on click", () => {
    const el = mount('<button data-cue-click="blip">go</button>');
    click(el);
    expect(oscCount()).toBe(1);
    expect(
      ctx().oscillators[0]!.frequency.find("setValueAtTime")?.args[0],
    ).toBe(950);
  });

  it("supports the data-cue shorthand", () => {
    const el = mount('<button data-cue="pop">go</button>');
    click(el);
    expect(
      ctx().oscillators[0]!.frequency.find("setValueAtTime")?.args[0],
    ).toBe(880);
  });

  it('falls back to the "click" preset for a bare attribute', () => {
    const el = mount("<button data-cue-click>go</button>");
    click(el);
    // "click" = triangle layer + noise layer
    expect(ctx().oscillators).toHaveLength(1);
    expect(ctx().oscillators[0]!.type).toBe("triangle");
    expect(ctx().bufferSources).toHaveLength(1);
  });

  it("matches clicks on descendants of the annotated element", () => {
    const el = mount(
      '<button data-cue-click="blip"><span>inner</span></button>',
    );
    click(el.querySelector("span")!);
    expect(oscCount()).toBe(1);
  });

  it("works for elements added after auto() was called", () => {
    const el = document.createElement("button");
    el.setAttribute("data-cue-click", "blip");
    document.body.append(el);
    click(el);
    expect(oscCount()).toBe(1);
  });

  it("skips disabled and aria-disabled elements", () => {
    const el = mount('<button disabled data-cue-click="blip">no</button>');
    click(el);
    const el2 = mount(
      '<button aria-disabled="true" data-cue-click="blip">no</button>',
    );
    click(el2);
    expect(oscCount()).toBe(0);
  });

  it("applies the data-cue-volume multiplier", () => {
    const el = mount(
      '<button data-cue-click="blip" data-cue-volume="0.5">go</button>',
    );
    click(el);
    const envelope = ctx().gains[1]!;
    expect(envelope.gain.find("linearRampToValueAtTime")?.args[0]).toBeCloseTo(
      0.075,
    );
  });
});

describe("cooldown", () => {
  it("throttles rapid repeats on the same element", () => {
    const el = mount('<button data-cue-click="blip">go</button>');
    click(el);
    click(el);
    expect(oscCount()).toBe(1);
  });

  it('can be disabled per element with data-cue-cooldown="0"', () => {
    const el = mount(
      '<button data-cue-click="blip" data-cue-cooldown="0">go</button>',
    );
    click(el);
    click(el);
    expect(oscCount()).toBe(2);
  });

  it("throttles per element, not globally", () => {
    mount(
      '<div><button id="a" data-cue-click="blip"></button><button id="b" data-cue-click="blip"></button></div>',
    );
    click(document.getElementById("a")!);
    click(document.getElementById("b")!);
    expect(oscCount()).toBe(2);
  });
});

describe("data-cue-hover", () => {
  it("plays when the pointer enters from outside", () => {
    const el = mount("<div data-cue-hover>hi</div>");
    hover(el);
    expect(oscCount()).toBe(1);
    expect(
      ctx().oscillators[0]!.frequency.find("setValueAtTime")?.args[0],
    ).toBe(600);
  });

  it("ignores pointer moves between the element´s own children", () => {
    const el = mount(
      '<div data-cue-hover><span id="a">a</span><span id="b">b</span></div>',
    );
    hover(el); // enter from outside
    const b = el.querySelector("#b")!;
    b.dispatchEvent(
      new MouseEvent("pointerover", {
        bubbles: true,
        relatedTarget: el.querySelector("#a"),
      }),
    );
    expect(oscCount()).toBe(1);
  });

  it("ignores synthetic hovers from touch taps", () => {
    const el = mount("<div data-cue-hover>hi</div>");
    const e = new MouseEvent("pointerover", {
      bubbles: true,
      relatedTarget: document.body,
    });
    Object.defineProperty(e, "pointerType", { value: "touch" });
    el.dispatchEvent(e);
    expect(oscCount()).toBe(0);
  });
});

describe("press and focus", () => {
  it("plays on pointerdown / pointerup", () => {
    const el = mount("<button data-cue-down data-cue-up>go</button>");
    el.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    // "tap" default = triangle + noise per event
    expect(ctx().oscillators).toHaveLength(2);
    expect(ctx().bufferSources).toHaveLength(2);
  });

  it("plays on focus and blur", () => {
    const el = mount('<input data-cue-focus="notify" data-cue-blur>');
    el.dispatchEvent(new Event("focusin", { bubbles: true }));
    expect(ctx().oscillators).toHaveLength(2); // notify has two layers
    el.dispatchEvent(new Event("focusout", { bubbles: true }));
    expect(ctx().oscillators).toHaveLength(3); // + default "hover"
  });
});

describe("data-cue-change", () => {
  function changeTo(el: HTMLInputElement, checked: boolean): void {
    el.checked = checked;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  it("plays toggle-on / toggle-off for checkboxes by default", () => {
    const el = mount(
      '<input type="checkbox" data-cue-change data-cue-cooldown="0">',
    ) as HTMLInputElement;
    changeTo(el, true);
    expect(
      ctx().oscillators[0]!.frequency.find("setValueAtTime")?.args[0],
    ).toBeCloseTo(523.25);
    changeTo(el, false);
    expect(
      ctx().oscillators[2]!.frequency.find("setValueAtTime")?.args[0],
    ).toBeCloseTo(783.99);
  });

  it("honors data-cue-on / data-cue-off overrides", () => {
    const el = mount(
      '<input type="checkbox" data-cue-on="pop" data-cue-off="blip" data-cue-cooldown="0">',
    ) as HTMLInputElement;
    changeTo(el, true);
    expect(
      ctx().oscillators[0]!.frequency.find("setValueAtTime")?.args[0],
    ).toBe(880);
    changeTo(el, false);
    expect(
      ctx().oscillators[1]!.frequency.find("setValueAtTime")?.args[0],
    ).toBe(950);
  });

  it('falls back to "blip" for non-checkable controls', () => {
    const el = mount(
      "<select data-cue-change><option>a</option><option>b</option></select>",
    );
    el.dispatchEvent(new Event("change", { bubbles: true }));
    expect(
      ctx().oscillators[0]!.frequency.find("setValueAtTime")?.args[0],
    ).toBe(950);
  });
});

describe("lifecycle", () => {
  it("stop() removes all listeners", () => {
    const el = mount('<button data-cue-click="blip">go</button>');
    cues.stop();
    click(el);
    expect(oscCount()).toBe(0);
  });

  it("the disposer returned by auto() is equivalent to stop()", () => {
    const disposeFn = cues.auto();
    const el = mount('<button data-cue-click="blip">go</button>');
    disposeFn();
    click(el);
    expect(oscCount()).toBe(0);
  });

  it("calling auto() again replaces the previous installation", () => {
    cues.auto();
    cues.auto();
    const el = mount(
      '<button data-cue-click="blip" data-cue-cooldown="0">go</button>',
    );
    click(el);
    expect(oscCount()).toBe(1);
  });

  it("respects a custom root", () => {
    cues.stop();
    mount(
      '<div><section id="inside"><button id="in" data-cue-click="blip" data-cue-cooldown="0"></button></section><button id="out" data-cue-click="blip" data-cue-cooldown="0"></button></div>',
    );
    cues.auto({ root: document.getElementById("inside")! });
    click(document.getElementById("in")!);
    click(document.getElementById("out")!);
    expect(oscCount()).toBe(1);
  });
});
