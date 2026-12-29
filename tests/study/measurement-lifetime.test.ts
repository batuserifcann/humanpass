import { afterEach, describe, expect, it, vi } from "vitest";
import { assess } from "@/lib/risk/score";
import { Collector } from "@/lib/study/browser-collector";
import { validMeasurement } from "@/lib/study/measurement-contract";
import { summarizeOperation } from "@/lib/study/server-features";
import { policy, visit } from "@/tests/fixtures/measurement-v1";

const epoch = 1_700_000_000_000;

const fire = (t: EventTarget, type: string, props: Record<string, unknown> = {}) =>
  t.dispatchEvent(Object.assign(new Event(type), props));

const setupEnv = () => {
  const win = Object.assign(new EventTarget(), { innerWidth: 300, innerHeight: 400, scrollY: 0 });
  const doc = Object.assign(new EventTarget(), { hidden: false, visibilityState: "visible" });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("innerWidth", 300);
  vi.stubGlobal("innerHeight", 400);
  const root = new EventTarget();
  let now = 1000;
  return {
    root,
    win,
    doc,
    clock: () => now,
    at: (ms: number) => {
      now = ms;
    },
  };
};

const runScenario = (measure?: boolean) => {
  const env = setupEnv();
  const c =
    measure === undefined
      ? new Collector("study-lifetime-session", env.clock)
      : new Collector("study-lifetime-session", env.clock, measure);
  const root = env.root as unknown as HTMLElement;
  env.at(1020);
  c.start(root);
  env.at(1030);
  fire(env.root, "keydown", { key: "a", repeat: false });
  env.at(1050);
  fire(env.root, "keydown", { key: "b", repeat: false });
  env.at(1060);
  fire(env.root, "pointerdown", { pointerType: "mouse", isPrimary: true, clientX: 0, clientY: 0 });
  env.at(1070);
  fire(env.root, "pointermove", {
    pointerType: "mouse",
    isPrimary: true,
    clientX: 30,
    clientY: 40,
    movementX: 30,
    movementY: 40,
  });
  env.at(1080);
  fire(env.root, "pointerup", { pointerType: "mouse", isPrimary: true, clientX: 30, clientY: 40 });
  env.at(1200);
  env.win.scrollY = 200;
  fire(env.win, "scroll");
  env.at(1210);
  fire(env.win, "blur");
  env.at(1220);
  fire(env.win, "focus");
  env.at(1230);
  env.doc.hidden = true;
  env.doc.visibilityState = "hidden";
  fire(env.doc, "visibilitychange");
  env.at(1240);
  env.doc.hidden = false;
  env.doc.visibilityState = "visible";
  fire(env.doc, "visibilitychange");
  env.at(1260);
  const batches = c.finish("op-lifetime");
  return { c, batches };
};

const normalized = (batches: ReturnType<Collector["finish"]>) =>
  batches.map((b) => ({ ...b, batchId: "normalized-batch" }));

const assessFixture = (operationId: string, cutoff: number, assessedAtMs: number) => {
  const evidence = summarizeOperation(visit, operationId, cutoff).evidence;
  const context = {
    studySessionId: visit.session.studySessionId,
    operationId,
    assessmentId: `${operationId}-${cutoff}`,
    assessedAtMs,
  };
  return { evidence, result: assess(context, evidence, policy) };
};

describe("Collector lifetime", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("emits identical V1 packets with measurement default off and on", () => {
    const off = runScenario();
    const on = runScenario(true);
    expect(off.c.lastMeasurement).toBeUndefined();
    expect(validMeasurement(on.c.lastMeasurement)).toBe(true);
    expect(off.batches.length).toBeGreaterThan(0);
    expect(off.batches.every((b) => b.schemaVersion === 1)).toBe(true);
    expect(normalized(on.batches)).toEqual(normalized(off.batches));

    const events = off.batches.flatMap((b) => b.events);
    expect(events.map((e) => e.type)).toEqual([
      "key_interval",
      "pointer",
      "scroll",
      "focus",
      "focus",
      "visibility",
      "visibility",
      "task_complete",
    ]);
    expect(events.flatMap((e) => (e.type === "key_interval" ? [e.intervalMs] : []))).toEqual([20]);
    expect(events.flatMap((e) => (e.type === "task_complete" ? [e.durationMs] : []))).toEqual([240]);
    const distances = events.flatMap((e) => (e.type === "pointer" ? [e.distance] : []));
    expect(distances).toHaveLength(1);
    expect(distances[0]).toBeCloseTo(0.1, 12);
  });

  it("has no listeners before start and no measurement listeners without consent", () => {
    const env = setupEnv();
    const rootSpy = vi.spyOn(env.root, "addEventListener");
    const winSpy = vi.spyOn(env.win, "addEventListener");
    const docSpy = vi.spyOn(env.doc, "addEventListener");
    const c = new Collector("s-no-consent", env.clock);

    env.at(1010);
    fire(env.root, "keydown", { key: "a", repeat: false });
    fire(env.root, "pointerdown", { pointerType: "mouse", clientX: 0, clientY: 0 });
    expect(rootSpy).not.toHaveBeenCalled();
    expect(winSpy).not.toHaveBeenCalled();
    expect(docSpy).not.toHaveBeenCalled();
    expect(() => c.finish("op-before-start")).toThrow("Data collection is not running.");

    c.start(env.root as unknown as HTMLElement);
    const rootTypes = rootSpy.mock.calls.map(([type]) => type);
    expect(rootTypes).toEqual(expect.arrayContaining(["keydown", "pointermove"]));
    for (const type of ["pointerdown", "pointerup", "pointercancel", "pointerleave", "keyup", "input"]) {
      expect(rootTypes).not.toContain(type);
    }
    expect(winSpy.mock.calls.filter(([type]) => type === "blur")).toHaveLength(1);
    expect(docSpy.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(1);

    fire(env.root, "pointerdown", { pointerType: "mouse", clientX: 0, clientY: 0 });
    fire(env.root, "input");
    env.at(1030);
    fire(env.root, "keydown", { key: "b", repeat: false });
    env.at(1050);
    fire(env.root, "keydown", { key: "c", repeat: false });
    const batches = c.finish("op-no-consent");
    expect(c.lastMeasurement).toBeUndefined();
    expect(
      batches.flatMap((b) => b.events).flatMap((e) => (e.type === "key_interval" ? [e.intervalMs] : []))
    ).toEqual([20]);

    const onEnv = setupEnv();
    const onRootSpy = vi.spyOn(onEnv.root, "addEventListener");
    const onC = new Collector("s-consent", onEnv.clock, true);
    onC.start(onEnv.root as unknown as HTMLElement);
    const onRootTypes = onRootSpy.mock.calls.map(([type]) => type);
    expect(onRootTypes).toEqual(expect.arrayContaining(["pointerdown", "pointerup", "input"]));
    onC.stop();
  });

  it("treats a second start while running as a no-op", () => {
    const env = setupEnv();
    const rootSpy = vi.spyOn(env.root, "addEventListener");
    const c = new Collector("s-double", env.clock, true);
    const root = env.root as unknown as HTMLElement;
    env.at(1020);
    c.start(root);
    const calls = rootSpy.mock.calls.length;

    env.at(1040);
    fire(env.root, "pointerdown", { pointerType: "mouse", isPrimary: true, clientX: 0, clientY: 0 });
    env.at(1050);
    fire(env.root, "pointerup", { pointerType: "mouse", isPrimary: true, clientX: 0, clientY: 0 });
    env.at(1100);
    c.start(root);
    expect(rootSpy.mock.calls.length).toBe(calls);

    env.at(1110);
    fire(env.root, "keydown", { key: "a", repeat: false });
    env.at(1130);
    fire(env.root, "keydown", { key: "b", repeat: false });
    env.at(1150);
    fire(env.root, "pointermove", {
      pointerType: "mouse",
      isPrimary: true,
      clientX: 30,
      clientY: 40,
      movementX: 30,
      movementY: 40,
    });
    env.at(1200);
    const events = c.finish("op-double").flatMap((b) => b.events);
    expect(events.flatMap((e) => (e.type === "key_interval" ? [e.intervalMs] : []))).toEqual([20]);
    expect(events.flatMap((e) => (e.type === "task_complete" ? [e.durationMs] : []))).toEqual([180]);
    expect(events.filter((e) => e.type === "pointer")).toHaveLength(1);
    expect(c.lastMeasurement?.marks.filter((m) => m.kind === "press").map((m) => m.at)).toEqual([20]);
    expect(c.lastMeasurement?.marks.filter((m) => m.kind === "release")).toHaveLength(1);
  });

  it("discards buffers on stop and ignores events until restarted", () => {
    const env = setupEnv();
    const c = new Collector("s-stop", env.clock, true);
    const root = env.root as unknown as HTMLElement;
    c.start(root);
    env.at(1010);
    fire(env.root, "keydown", { key: "a", repeat: false });
    env.at(1030);
    fire(env.root, "keydown", { key: "b", repeat: false });
    env.at(1040);
    fire(env.root, "pointerdown", { pointerType: "mouse", isPrimary: true, clientX: 0, clientY: 0 });

    c.stop();
    expect(c.lastMeasurement).toBeUndefined();
    expect(() => c.finish("op-stopped")).toThrow("Data collection is not running.");

    env.at(1050);
    fire(env.root, "keydown", { key: "c", repeat: false });
    fire(env.root, "pointermove", { pointerType: "mouse", movementX: 30, movementY: 40 });

    env.at(1100);
    c.start(root);
    env.at(1110);
    fire(env.root, "keydown", { key: "d", repeat: false });
    env.at(1130);
    fire(env.root, "keydown", { key: "e", repeat: false });
    env.at(1140);
    const events = c.finish("op-after-stop").flatMap((b) => b.events);
    expect(events.map((e) => e.type)).toEqual(["key_interval", "task_complete"]);
    expect(events.flatMap((e) => (e.type === "key_interval" ? [e.intervalMs] : []))).toEqual([20]);
    expect(events.flatMap((e) => (e.type === "task_complete" ? [e.durationMs] : []))).toEqual([40]);
  });

  it("resets key intervals and drag state across consecutive tasks", () => {
    const env = setupEnv();
    const c = new Collector("s-seq", env.clock, true);
    const root = env.root as unknown as HTMLElement;
    env.at(1010);
    c.start(root);
    env.at(1020);
    fire(env.root, "keydown", { key: "a", repeat: false });
    env.at(1050);
    fire(env.root, "keydown", { key: "b", repeat: false });
    env.at(1060);
    fire(env.root, "pointerdown", { pointerType: "mouse", isPrimary: true, clientX: 0, clientY: 0 });
    env.at(1070);
    fire(env.root, "pointermove", {
      pointerType: "mouse",
      isPrimary: true,
      clientX: 30,
      clientY: 40,
      movementX: 30,
      movementY: 40,
    });
    const first = c.finish("op-t1").flatMap((b) => b.events);
    expect(first.flatMap((e) => (e.type === "key_interval" ? [e.intervalMs] : []))).toEqual([30]);
    const m1 = c.lastMeasurement;
    expect(m1?.buckets.reduce((sum, b) => sum + b.drag, 0)).toBeCloseTo(0.1, 12);
    expect(m1?.marks.filter((m) => m.kind === "press")).toHaveLength(1);

    env.at(1500);
    fire(env.root, "keydown", { key: "idle", repeat: false });
    fire(env.root, "pointermove", { pointerType: "mouse", movementX: 300, movementY: 300 });

    env.at(1600);
    c.start(root);
    expect(c.lastMeasurement).toBeUndefined();
    env.at(1610);
    fire(env.root, "keydown", { key: "x", repeat: false });
    env.at(1660);
    fire(env.root, "keydown", { key: "y", repeat: false });
    const move = (ms: number, x: number, y: number) => {
      env.at(ms);
      fire(env.root, "pointermove", {
        pointerType: "mouse",
        isPrimary: true,
        clientX: x,
        clientY: y,
        movementX: 30,
        movementY: 40,
      });
    };
    move(1700, 300, 400);
    move(1820, 330, 440);
    move(1940, 360, 480);
    env.at(1960);
    const batches = c.finish("op-t2");
    const second = batches.flatMap((b) => b.events);
    expect(batches.every((b) => b.operationId === "op-t2")).toBe(true);
    expect(second.every((e) => e.elapsedMs >= 600)).toBe(true);
    expect(second.flatMap((e) => (e.type === "key_interval" ? [e.intervalMs] : []))).toEqual([50]);

    const m2 = c.lastMeasurement;
    expect(validMeasurement(m2)).toBe(true);
    expect(m2?.buckets.reduce((sum, b) => sum + b.drag, 0)).toBe(0);
    expect(m2?.marks.filter((m) => m.kind === "press")).toHaveLength(0);
    expect(m2?.marks.filter((m) => m.kind === "release")).toHaveLength(0);
    expect(m2?.marks.filter((m) => m.kind === "key").map((m) => m.at)).toEqual([10, 60]);
  });

  it("keeps V1 baseline assess equal off/on and gives no score when evidence is missing", () => {
    const baseline = assessFixture("op-002", 4, epoch + 2700);
    const off = runScenario();
    const offAssess = assessFixture("op-002", 4, epoch + 2700);
    const on = runScenario(true);
    const onAssess = assessFixture("op-002", 4, epoch + 2700);

    expect(off.c.lastMeasurement).toBeUndefined();
    expect(validMeasurement(on.c.lastMeasurement)).toBe(true);
    expect(normalized(off.batches)).toEqual(normalized(on.batches));
    expect(offAssess).toEqual(baseline);
    expect(onAssess).toEqual(offAssess);
    expect(onAssess.result).toMatchObject({
      state: "low_risk",
      reasonCodes: ["low_score"],
      policyVersion: "rehearsal-v1",
    });
    expect(onAssess.result.automationScore).toBeCloseTo(0.15);

    const missing = assessFixture("op-003", 5, epoch + 3600);
    expect(missing.evidence.evidenceWindow.browserSeq).toBeNull();
    expect(missing.evidence.features.durationMs).toBeNull();
    expect(missing.result).toMatchObject({
      state: "insufficient_evidence",
      reasonCodes: ["missing_browser_evidence"],
      automationScore: null,
    });
    expect(missing.result.automationScore).toBeNull();
    expect(assessFixture("op-003", 6, epoch + 4000).result.automationScore).toBeCloseTo(0.3);
  });
});
