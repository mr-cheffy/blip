import { installUnlock } from "./engine";
import { play } from "./play";
import type { AutoOptions, PlayOptions } from "./types";

type Kind = "click" | "hover" | "down" | "up" | "focus" | "blur" | "change";

interface Binding {
  kind: Kind;
  event: string;
  selector: string;
  attr: string;
  fallback: string;
}

const BINDINGS: Binding[] = [
  {
    kind: "click",
    event: "click",
    selector: "[data-cue-click],[data-cue]",
    attr: "data-cue-click",
    fallback: "click",
  },
  {
    kind: "hover",
    event: "pointerover",
    selector: "[data-cue-hover]",
    attr: "data-cue-hover",
    fallback: "hover",
  },
  {
    kind: "down",
    event: "pointerdown",
    selector: "[data-cue-down]",
    attr: "data-cue-down",
    fallback: "tap",
  },
  {
    kind: "up",
    event: "pointerup",
    selector: "[data-cue-up]",
    attr: "data-cue-up",
    fallback: "tap",
  },
  {
    kind: "focus",
    event: "focusin",
    selector: "[data-cue-focus]",
    attr: "data-cue-focus",
    fallback: "hover",
  },
  {
    kind: "blur",
    event: "focusout",
    selector: "[data-cue-blur]",
    attr: "data-cue-blur",
    fallback: "hover",
  },
  {
    kind: "change",
    event: "change",
    selector: "[data-cue-change],[data-cue-on],[data-cue-off]",
    attr: "data-cue-change",
    fallback: "blip",
  },
];

const DEFAULT_COOLDOWN_MS = 50;

const lastPlayed = new WeakMap<Element, Partial<Record<Kind, number>>>();

let dispose: (() => void) | null = null;

/**
 * Attribute value, treating a missing attribute and an empty one the same:
 * `data-cue-click` with no value means "use the default sound for this event".
 */
function attrValue(el: Element, name: string): string | null {
  const v = el.getAttribute(name);
  return v === null || v === "" ? null : v;
}

function isDisabled(el: Element): boolean {
  return el.closest(':is(:disabled, [aria-disabled="true"])') !== null;
}

function cooldownOk(el: Element, kind: Kind, defaultMs: number): boolean {
  const attr = el.getAttribute("data-cue-cooldown");
  const parsed = attr === null ? NaN : parseFloat(attr);
  const ms = Number.isFinite(parsed) ? parsed : defaultMs;
  if (ms <= 0) return true;
  const now = Date.now();
  let times = lastPlayed.get(el);
  if (!times) {
    times = {};
    lastPlayed.set(el, times);
  }
  const last = times[kind];
  if (last !== undefined && now - last < ms) return false;
  times[kind] = now;
  return true;
}

function isCheckable(el: Element): el is HTMLInputElement {
  return (
    el instanceof HTMLInputElement &&
    (el.type === "checkbox" || el.type === "radio")
  );
}

function resolveSound(el: Element, binding: Binding): string {
  if (binding.kind === "change" && isCheckable(el)) {
    return el.checked
      ? (attrValue(el, "data-cue-on") ??
          attrValue(el, binding.attr) ??
          "toggle-on")
      : (attrValue(el, "data-cue-off") ??
          attrValue(el, binding.attr) ??
          "toggle-off");
  }
  let name = attrValue(el, binding.attr);
  if (name === null && binding.kind === "click")
    name = attrValue(el, "data-cue");
  return name ?? binding.fallback;
}

function handle(e: Event, binding: Binding, defaultCooldown: number): void {
  const target = e.target;
  if (!(target instanceof Element)) return;
  const el = target.closest(binding.selector);
  if (!el || isDisabled(el)) return;

  if (binding.kind === "hover") {
    const pe = e as PointerEvent;
    // Emulate pointerenter: ignore moves between the element's own children.
    const related = pe.relatedTarget as Node | null;
    if (related && el.contains(related)) return;
    // A tap on a touchscreen fires pointerover right before pointerdown;
    // that is not a hover, and the click sound already covers it.
    if (pe.pointerType === "touch") return;
  }

  if (!cooldownOk(el, binding.kind, defaultCooldown)) return;

  const opts: PlayOptions = {};
  const volAttr = el.getAttribute("data-cue-volume");
  if (volAttr !== null) {
    const vol = parseFloat(volAttr);
    if (Number.isFinite(vol)) opts.volume = vol;
  }
  play(resolveSound(el, binding), opts);
}

/**
 * Start watching the page and play sounds automatically for any element
 * carrying `data-cue-*` attributes. Uses delegated, capture-phase listeners,
 * so elements added to the DOM later just work — no re-scanning needed.
 *
 * Calling it again replaces the previous installation (e.g. to change
 * options). Returns a function that stops the binding, same as `stop()`.
 */
export function auto(options: AutoOptions = {}): () => void {
  stop();
  if (typeof document === "undefined") return stop;
  installUnlock();
  const root = options.root ?? document;
  const cooldown = options.cooldown ?? DEFAULT_COOLDOWN_MS;
  const installed: Array<[string, EventListener]> = [];
  for (const binding of BINDINGS) {
    const listener: EventListener = (e) => handle(e, binding, cooldown);
    root.addEventListener(binding.event, listener, {
      capture: true,
      passive: true,
    });
    installed.push([binding.event, listener]);
  }
  dispose = () => {
    for (const [event, listener] of installed) {
      root.removeEventListener(event, listener, { capture: true });
    }
  };
  return stop;
}

/** Remove the listeners installed by `auto()`. Safe to call anytime. */
export function stop(): void {
  dispose?.();
  dispose = null;
}
