import { afterEach, describe, expect, it, vi } from "vitest";
import { validMeasurement } from "@/lib/study/measurement-contract";
import { MeasurementCollector } from "@/lib/study/measurement-collector";
import { sequenceStats } from "@/lib/study/measurement-sequence";

const fire = (t: EventTarget, type: string, props: Record<string, unknown> = {}) =>
  t.dispatchEvent(Object.assign(new Event(type), props));

function setup() {
  const win = Object.assign(new EventTarget(), { innerWidth: 300, innerHeight: 400, scrollY: 0 });
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  const root = new EventTarget(),
    ac = new AbortController();
  let now = 0;
  const c = new MeasurementCollector(root as unknown as HTMLElement, () => now, ac.signal);
  return {
    root,
    win,
    doc,
    c,
    at: (ms: number) => {
      now = ms;
    },
  };
}

describe("MeasurementCollector", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("records fractional path privately and stops on abort", () => {
    const win = Object.assign(new EventTarget(), { innerWidth: 300, innerHeight: 400, scrollY: 0 });
    vi.stubGlobal("window", win);
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
    const root = new EventTarget(),
      ac = new AbortController();
    let now = 0;
    const c = new MeasurementCollector(root as unknown as HTMLElement, () => now, ac.signal);
    now = 10;
    fire(root, "pointerdown", { pointerType: "mouse", clientX: 0.5, clientY: 0.25 });
    now = 20;
    fire(root, "pointermove", { pointerType: "mouse", clientX: 30.5, clientY: 40.25 });
    fire(root, "pointerup", { pointerType: "mouse" });
    fire(root, "keydown", { key: "s3cr3t", repeat: false });
    fire(root, "keydown", { key: "s3cr3t", repeat: true });
    fire(root, "input");
    fire(root, "input");
    c.activate();
    c.activate();
    const before = JSON.stringify(c.finish("op_1", 1000));
    ac.abort();
    fire(root, "pointerdown", { pointerType: "touch" });
    fire(root, "keydown", { key: "later", repeat: false });
    fire(win, "blur");
    expect(JSON.stringify(c.finish("op_1", 1000))).toBe(before);
    const m = c.finish("op_1", 1000);
    expect(validMeasurement(m)).toBe(true);
    expect(m.buckets[0]?.path).toBeCloseTo(0.1, 12);
    expect(m.buckets[0]?.drag).toBeCloseTo(0.1, 12);
    expect(before).not.toContain("s3cr3t");
    expect(m.marks.every((k) => Object.keys(k).join() === "at,kind,method")).toBe(true);
    expect(m.marks.filter((k) => k.kind === "key")).toHaveLength(1);
    expect(m.marks.filter((k) => k.kind === "input").map((k) => k.method)).toEqual(["keyboard", "unknown"]);
    expect(m.marks.filter((k) => k.kind === "activate")).toHaveLength(2);
  });

  it("tracks pen to keyboard to touch to mouse transitions and validates pen marks", () => {
    const { root, c, at } = setup();
    at(10);
    fire(root, "pointerdown", { pointerType: "pen", isPrimary: true, clientX: 0, clientY: 0 });
    at(20);
    fire(root, "pointerup", { pointerType: "pen", isPrimary: true });
    at(30);
    fire(root, "keydown", { key: "a", repeat: false });
    at(40);
    fire(root, "keyup", { key: "a" });
    at(50);
    fire(root, "pointerdown", { pointerType: "touch", isPrimary: true, clientX: 10, clientY: 10 });
    at(60);
    fire(root, "pointerup", { pointerType: "touch", isPrimary: true });
    at(70);
    fire(root, "pointerdown", { pointerType: "mouse", isPrimary: true, clientX: 20, clientY: 20 });
    at(80);
    fire(root, "pointerup", { pointerType: "mouse", isPrimary: true });
    const m = c.finish("op_pen", 200);
    expect(validMeasurement(m)).toBe(true);
    expect(m.marks.filter((k) => k.method === "pen").map((k) => k.kind)).toEqual(["press", "release"]);
    const seq = sequenceStats(m.marks, 200);
    expect(seq.methods).toEqual(["pen", "keyboard", "touch", "mouse"]);
    expect(seq.transitions).toEqual([10, 20, 10]);
  });

  it("classifies unrecognized pointer types as unknown without phantom path on switch", () => {
    const { root, c, at } = setup();
    at(10);
    fire(root, "pointerdown", { pointerType: "eraser", clientX: 0, clientY: 0 });
    at(20);
    fire(root, "pointermove", { pointerType: "eraser", clientX: 30, clientY: 40 });
    at(30);
    fire(root, "pointermove", { pointerType: "mouse", clientX: 330, clientY: 440 });
    at(40);
    fire(root, "pointermove", { pointerType: "mouse", clientX: 360, clientY: 480 });
    at(50);
    fire(root, "pointerup", { pointerType: "eraser" });
    const m = c.finish("op_unknown", 200);
    expect(validMeasurement(m)).toBe(true);
    expect(m.marks.find((k) => k.kind === "press")?.method).toBe("unknown");
    expect(m.marks.filter((k) => k.kind === "input").map((k) => k.method)).toEqual(["mouse"]);
    const seq = sequenceStats(m.marks, 200);
    expect(seq.methods).toEqual(["mouse"]);
    expect(seq.transitions).toEqual([]);
    expect(m.buckets[0]?.path).toBeCloseTo(0.2, 12);
  });

  it("does not connect separate contacts or moves after release, cancel or pointerleave", () => {
    const { root, c, at } = setup();
    const move = (ms: number, x: number, y: number) => {
      at(ms);
      fire(root, "pointermove", { pointerType: "mouse", clientX: x, clientY: y });
    };
    at(5);
    fire(root, "pointerdown", { pointerType: "mouse", clientX: 0, clientY: 0 });
    move(10, 30, 40);
    at(15);
    fire(root, "pointerup", { pointerType: "mouse", clientX: 30, clientY: 40 });
    move(20, 300, 400);
    move(25, 330, 440);
    at(30);
    fire(root, "pointerdown", { pointerType: "mouse", clientX: 0, clientY: 0 });
    move(35, 30, 40);
    at(40);
    fire(root, "pointercancel", { pointerType: "mouse" });
    move(45, 330, 440);
    move(50, 360, 480);
    at(55);
    fire(root, "pointerdown", { pointerType: "mouse", clientX: 0, clientY: 0 });
    at(60);
    fire(root, "pointerleave", { pointerType: "mouse", clientX: 0, clientY: 0 });
    move(65, 330, 440);
    move(70, 360, 480);
    const m = c.finish("op_paths", 200);
    expect(validMeasurement(m)).toBe(true);
    expect(m.buckets).toHaveLength(1);
    expect(m.buckets[0]?.path).toBeCloseTo(0.5, 12);
    expect(m.buckets[0]?.drag).toBeCloseTo(0.2, 12);
  });

  it("resets pressed and motion tracking on blur and hidden", () => {
    const { root, win, doc, c, at } = setup();
    at(10);
    fire(root, "pointerdown", { pointerType: "mouse", clientX: 0, clientY: 0 });
    at(20);
    fire(root, "pointermove", { pointerType: "mouse", clientX: 30, clientY: 40 });
    at(30);
    fire(win, "blur");
    at(40);
    fire(root, "pointermove", { pointerType: "mouse", clientX: 330, clientY: 440 });
    at(50);
    fire(root, "pointermove", { pointerType: "mouse", clientX: 360, clientY: 480 });
    at(60);
    fire(root, "pointerdown", { pointerType: "touch", clientX: 0, clientY: 0 });
    at(70);
    doc.visibilityState = "hidden";
    fire(doc, "visibilitychange");
    at(80);
    fire(root, "pointermove", { pointerType: "touch", clientX: 330, clientY: 440 });
    at(90);
    fire(root, "pointermove", { pointerType: "touch", clientX: 360, clientY: 480 });
    const m = c.finish("op_reset", 200);
    expect(validMeasurement(m)).toBe(true);
    expect(m.marks.filter((k) => k.kind === "blur" || k.kind === "hidden").map((k) => k.kind)).toEqual([
      "blur",
      "hidden",
    ]);
    expect(m.buckets).toHaveLength(1);
    expect(m.buckets[0]?.path).toBeCloseTo(0.3, 12);
    expect(m.buckets[0]?.drag).toBeCloseTo(0.1, 12);
  });

  it("ignores non-primary touch for pointerdown, move, up, cancel and leave", () => {
    const { root, c, at } = setup();
    at(10);
    fire(root, "pointerdown", { pointerType: "touch", isPrimary: true, clientX: 0, clientY: 0 });
    at(20);
    fire(root, "pointerdown", { pointerType: "touch", isPrimary: false, clientX: 300, clientY: 400 });
    at(30);
    fire(root, "pointermove", { pointerType: "touch", isPrimary: false, clientX: 300, clientY: 400 });
    at(40);
    fire(root, "pointermove", { pointerType: "touch", isPrimary: true, clientX: 30, clientY: 40 });
    at(50);
    fire(root, "pointerup", { pointerType: "touch", isPrimary: false });
    at(55);
    fire(root, "pointercancel", { pointerType: "touch", isPrimary: false });
    at(60);
    fire(root, "pointerleave", { pointerType: "touch", isPrimary: false });
    at(70);
    fire(root, "pointermove", { pointerType: "touch", isPrimary: true, clientX: 60, clientY: 80 });
    at(80);
    fire(root, "pointerup", { pointerType: "touch", isPrimary: true });
    const m = c.finish("op_secondary", 200);
    expect(validMeasurement(m)).toBe(true);
    expect(m.marks.filter((k) => k.kind === "press")).toHaveLength(1);
    expect(m.marks.filter((k) => k.kind === "release")).toHaveLength(1);
    expect(m.marks.filter((k) => k.kind === "cancel")).toHaveLength(0);
    expect(m.buckets[0]?.path).toBeCloseTo(0.2, 12);
    expect(m.buckets[0]?.drag).toBeCloseTo(0.2, 12);
  });
});
