/**
 * Minimal AudioContext stand-in for jsdom. Records every node and AudioParam
 * event so tests can assert on what got scheduled.
 */

export interface ParamEvent {
  method: string;
  args: number[];
}

export class MockParam {
  events: ParamEvent[] = [];
  constructor(public value = 0) {}
  setValueAtTime(value: number, time: number): this {
    this.events.push({ method: "setValueAtTime", args: [value, time] });
    this.value = value;
    return this;
  }
  linearRampToValueAtTime(value: number, time: number): this {
    this.events.push({
      method: "linearRampToValueAtTime",
      args: [value, time],
    });
    this.value = value;
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number): this {
    this.events.push({
      method: "exponentialRampToValueAtTime",
      args: [value, time],
    });
    this.value = value;
    return this;
  }
  setTargetAtTime(value: number, time: number, timeConstant: number): this {
    this.events.push({
      method: "setTargetAtTime",
      args: [value, time, timeConstant],
    });
    this.value = value;
    return this;
  }
  find(method: string): ParamEvent | undefined {
    return this.events.find((e) => e.method === method);
  }
}

export class MockNode {
  connections: MockNode[] = [];
  connect(node: MockNode): MockNode {
    this.connections.push(node);
    return node;
  }
  disconnect(): void {
    this.connections = [];
  }
}

export class MockOscillator extends MockNode {
  type = "sine";
  frequency = new MockParam(440);
  detune = new MockParam(0);
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  onended: (() => void) | null = null;
  start(time = 0): void {
    this.startedAt = time;
  }
  stop(time = 0): void {
    this.stoppedAt = time;
  }
}

export class MockBufferSource extends MockNode {
  buffer: unknown = null;
  loop = false;
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  onended: (() => void) | null = null;
  start(time = 0): void {
    this.startedAt = time;
  }
  stop(time = 0): void {
    this.stoppedAt = time;
  }
}

export class MockGain extends MockNode {
  gain = new MockParam(1);
}

export class MockFilter extends MockNode {
  type = "lowpass";
  frequency = new MockParam(350);
  Q = new MockParam(1);
}

export class MockCompressor extends MockNode {
  threshold = new MockParam(-24);
  knee = new MockParam(30);
  ratio = new MockParam(12);
  attack = new MockParam(0.003);
  release = new MockParam(0.25);
}

export class MockAudioContext {
  currentTime = 0;
  sampleRate = 44100;
  state: AudioContextState = "running";
  destination = new MockNode();

  oscillators: MockOscillator[] = [];
  bufferSources: MockBufferSource[] = [];
  gains: MockGain[] = [];
  filters: MockFilter[] = [];
  compressors: MockCompressor[] = [];
  resumeCalls = 0;

  createOscillator(): MockOscillator {
    const node = new MockOscillator();
    this.oscillators.push(node);
    return node;
  }
  createBufferSource(): MockBufferSource {
    const node = new MockBufferSource();
    this.bufferSources.push(node);
    return node;
  }
  createGain(): MockGain {
    const node = new MockGain();
    this.gains.push(node);
    return node;
  }
  createBiquadFilter(): MockFilter {
    const node = new MockFilter();
    this.filters.push(node);
    return node;
  }
  createDynamicsCompressor(): MockCompressor {
    const node = new MockCompressor();
    this.compressors.push(node);
    return node;
  }
  createBuffer(_channels: number, length: number, _sampleRate: number) {
    return { length, getChannelData: () => new Float32Array(length) };
  }
  resume(): Promise<void> {
    this.resumeCalls++;
    this.state = "running";
    return Promise.resolve();
  }
}

/**
 * Replace window.AudioContext with the mock and return the list that every
 * constructed instance is pushed onto (the engine creates at most one).
 */
export function installMockAudio(
  initialState: AudioContextState = "running",
): MockAudioContext[] {
  const instances: MockAudioContext[] = [];
  (window as unknown as { AudioContext: unknown }).AudioContext =
    class extends MockAudioContext {
      constructor() {
        super();
        this.state = initialState;
        instances.push(this);
      }
    };
  return instances;
}

/** Flush pending microtasks (e.g. the resume().then() path). */
export async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}
