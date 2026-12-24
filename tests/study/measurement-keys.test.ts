import { afterEach, describe, expect, it, vi } from "vitest";
import { validMeasurement } from "@/lib/study/measurement-contract";
import type { Mark } from "@/lib/study/measurement-contract";
import { Collector } from "@/lib/study/browser-collector";
import { MeasurementCollector } from "@/lib/study/measurement-collector";
import { keyStats } from "@/lib/study/measurement-keys";
import { Motion } from "@/lib/study/measurement-motion";

const key = (at: number, kind: Mark["kind"] = "key"): Mark => ({ at, kind, method: "keyboard" });

describe("keyStats", () => {
  it("returns null mean for no keys or a single key", () => {
    expect(keyStats([])).toEqual({ intervals: [], meanMs: null });
    expect(keyStats([key(40), key(80, "press")])).toEqual({ intervals: [], meanMs: null });
  });

  it("computes 120ms intervals and their mean using only key marks", () => {
    const marks = [key(50), key(70, "press"), key(170), key(200, "input"), key(290)];
    expect(keyStats(marks)).toEqual({ intervals: [120, 120], meanMs: 120 });
  });

  it("preserves real zero differences, including at time zero", () => {
    expect(keyStats([key(0), key(0), key(120)])).toEqual({
      intervals: [0, 120],
      meanMs: 60,
    });
  });

  it("does not interpolate intervals across blur or hidden", () => {
    expect(keyStats([key(0), key(10, "blur"), key(20), key(140)])).toEqual({
      intervals: [120],
      meanMs: 120,
    });
    expect(keyStats([key(0), key(10, "hidden"), key(15, "visible"), key(16, "focus"), key(20)])).toEqual({
      intervals: [],
      meanMs: null,
    });
  });
});

const fire = (target: EventTarget, type: string, props: Record<string, unknown> = {}): void => {
  target.dispatchEvent(Object.assign(new Event(type), props));
};

const stubDom = (): { win: EventTarget; root: HTMLElement } => {
  const win = Object.assign(new EventTarget(), { scrollY: 0, innerWidth: 1024, innerHeight: 768 });
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible", hidden: false });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  return { win, root: new EventTarget() as unknown as HTMLElement };
};

describe("bulk and repeat support", () => {
  it("validates repeat and bulk marks", () => {
    expect(
      validMeasurement({
        version: 2,
        operationId: "op_1",
        durationMs: 100,
        buckets: [],
        marks: [
          { at: 0, kind: "cue", method: "unknown" },
          { at: 10, kind: "repeat", method: "keyboard" },
          { at: 20, kind: "bulk", method: "unknown" },
        ],
      })
    ).toBe(true);
  });

  it("does not bridge key intervals across bulk or unknown input", () => {
    const bulk: Mark = { at: 50, kind: "bulk", method: "unknown" };
    const unknownInput: Mark = { at: 50, kind: "input", method: "unknown" };
    expect(keyStats([key(0), bulk, key(120), key(240)])).toEqual({ intervals: [120], meanMs: 120 });
    expect(
      keyStats([key(0), unknownInput, key(120), { at: 150, kind: "repeat", method: "keyboard" }, key(240)])
    ).toEqual({ intervals: [120], meanMs: 120 });
  });
});

describe("collectors", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("emits repeat and bulk marks, resets key flag on input, and keeps activation unknown after bulk", () => {
    const { win, root } = stubDom();
    let now = 0;
    const resetSpy = vi.spyOn(Motion.prototype, "reset");
    const collector = new MeasurementCollector(root, () => now, new AbortController().signal);

    now = 10;
    fire(root, "pointerdown", { isPrimary: true, pointerType: "mouse", clientX: 4, clientY: 6 });
    expect(resetSpy).toHaveBeenLastCalledWith(10);
    now = 15;
    fire(win, "blur");
    expect(resetSpy).toHaveBeenLastCalledWith();

    now = 20;
    fire(root, "keydown", { repeat: false });
    now = 30;
    fire(root, "keydown", { repeat: true });
    now = 40;
    fire(root, "input", { inputType: "insertText", data: "a" });
    now = 45;
    fire(root, "input", { inputType: "insertText", data: "b" });
    now = 50;
    fire(root, "input", { inputType: "insertFromPaste", data: "pasted secret" });
    now = 55;
    collector.activate();
    now = 60;
    fire(root, "input", { inputType: "insertText", data: "ab" });
    now = 70;
    fire(root, "input", { inputType: "insertText", data: "z" });

    const { marks } = collector.finish("op1", 100);
    expect(marks).toEqual([
      { at: 0, kind: "cue", method: "unknown" },
      { at: 10, kind: "press", method: "mouse" },
      { at: 15, kind: "blur", method: "mouse" },
      { at: 20, kind: "key", method: "keyboard" },
      { at: 30, kind: "repeat", method: "keyboard" },
      { at: 40, kind: "input", method: "keyboard" },
      { at: 45, kind: "input", method: "unknown" },
      { at: 50, kind: "bulk", method: "unknown" },
      { at: 55, kind: "activate", method: "unknown" },
      { at: 60, kind: "bulk", method: "unknown" },
      { at: 70, kind: "input", method: "unknown" },
    ]);
    expect(JSON.stringify(marks)).not.toContain("secret");
  });

  it("stops both collectors and discards buffered data on pagehide", () => {
    const { win, root } = stubDom();
    let now = 0;
    const resetSpy = vi.spyOn(Motion.prototype, "reset");
    const collector = new Collector("study_1", () => now, true);
    collector.start(root);

    now = 10;
    fire(root, "pointerdown", { isPrimary: true, pointerType: "mouse", clientX: 2, clientY: 3 });
    fire(root, "keydown", { repeat: false });
    now = 20;
    fire(root, "keydown", { repeat: false });
    collector.lastMeasurement = { version: 2, operationId: "old", durationMs: 5, buckets: [], marks: [] };
    const resetCalls = resetSpy.mock.calls.length;

    now = 30;
    fire(win, "pagehide");
    expect(collector.lastMeasurement).toBeUndefined();
    expect(() => collector.finish("discarded")).toThrow();

    fire(root, "pointerdown", { isPrimary: true, pointerType: "mouse", clientX: 8, clientY: 9 });
    fire(win, "blur");
    expect(resetSpy.mock.calls.length).toBe(resetCalls);

    now = 40;
    collector.start(root);
    now = 50;
    const batches = collector.finish("fresh");
    const events = batches.flatMap((b) => b.events);
    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe("task_complete");
  });
});
