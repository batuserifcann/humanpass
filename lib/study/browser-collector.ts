import type { BrowserEvent, BrowserEventBatch } from "./contracts";
import type { Measurement } from "./measurement-contract";
import { MeasurementCollector } from "./measurement-collector";

type Signal<T> = T extends BrowserEvent ? Omit<T, "seq" | "elapsedMs"> : never;
type Sample = Signal<BrowserEvent>;

export class Collector {
  private events: BrowserEvent[] = [];
  private seq = 0;
  private zero = performance.now();
  private started = 0;
  private listeners?: AbortController;
  private measurementCollector?: MeasurementCollector;
  lastMeasurement?: Measurement;
  private last = { pointer: -Infinity, scroll: -Infinity };
  constructor(
    private sessionId: string,
    private clock = () => performance.now(),
    private readonly measure = false
  ) {
    this.zero = clock();
  }
  private elapsed() {
    return Math.floor(this.clock() - this.zero);
  }
  record(sample: Sample) {
    if (!this.listeners) return;
    const elapsedMs = this.elapsed();
    if (sample.type === "pointer" || sample.type === "scroll") {
      if (elapsedMs - this.last[sample.type] < 100) return;
      this.last[sample.type] = elapsedMs;
    }
    if (sample.type === "click") {
      try {
        this.measurementCollector?.activate();
      } catch {
        this.measurementCollector = undefined;
      }
    }
    this.events.push({ ...sample, seq: ++this.seq, elapsedMs });
  }
  start(root: HTMLElement) {
    if (this.listeners) return;
    this.lastMeasurement = undefined;
    this.measurementCollector = undefined;
    this.started = this.elapsed();
    this.listeners = new AbortController();
    if (this.measure) {
      try {
        this.measurementCollector = new MeasurementCollector(
          root,
          () => this.elapsed() - this.started,
          this.listeners.signal
        );
      } catch {
        this.measurementCollector = undefined;
      }
    }
    const options = { signal: this.listeners.signal, passive: true };
    let key: number | undefined,
      y = window.scrollY;
    root.addEventListener(
      "keydown",
      () => {
        const now = this.elapsed();
        if (key !== undefined) this.record({ type: "key_interval", intervalMs: now - key });
        key = now;
      },
      options
    );
    root.addEventListener(
      "pointermove",
      (e) =>
        this.record({
          type: "pointer",
          distance: Math.hypot(e.movementX, e.movementY) / Math.max(1, Math.hypot(innerWidth, innerHeight)),
        }),
      options
    );
    window.addEventListener(
      "scroll",
      () => {
        this.record({ type: "scroll", delta: (window.scrollY - y) / Math.max(innerHeight, 1) });
        y = window.scrollY;
      },
      options
    );
    window.addEventListener("blur", () => this.record({ type: "focus", focused: false }), options);
    window.addEventListener("focus", () => this.record({ type: "focus", focused: true }), options);
    document.addEventListener(
      "visibilitychange",
      () => this.record({ type: "visibility", visible: !document.hidden }),
      options
    );
    window.addEventListener("pagehide", () => this.stop(), options);
  }
  stop() {
    this.listeners?.abort();
    this.listeners = undefined;
    this.measurementCollector = undefined;
    this.lastMeasurement = undefined;
    this.events = [];
  }
  finish(operationId: string): BrowserEventBatch[] {
    if (!this.listeners) throw new Error("Data collection is not running.");
    const durationMs = this.elapsed() - this.started;
    this.record({ type: "task_complete", durationMs });
    let measurement: Measurement | undefined;
    try {
      measurement = this.measurementCollector?.finish(operationId, durationMs) ?? undefined;
    } catch {
      measurement = undefined;
    }
    const events = this.events;
    this.stop();
    this.lastMeasurement = measurement;
    const batches: BrowserEventBatch[] = [];
    let bytes = 0;
    for (let i = 0; i < events.length; i += 300) {
      const batch: BrowserEventBatch = {
        schemaVersion: 1,
        studySessionId: this.sessionId,
        operationId,
        batchId: crypto.randomUUID(),
        events: [events[i], ...events.slice(i + 1, i + 300)],
      };
      bytes += new TextEncoder().encode(JSON.stringify(batch)).length;
      if (bytes > 1024 * 1024) throw new Error("Data limit exceeded.");
      batches.push(batch);
    }
    return batches;
  }
}
