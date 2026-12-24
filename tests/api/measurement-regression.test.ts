import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { POST } from "@/app/api/research/measurements/route";
import { enabled } from "@/lib/server/measurement-store";
import { researchRequest } from "@/lib/server/research-http";
import { studyRequest, withStudy } from "@/lib/server/study-store";
import { STUDY_TASKS } from "@/lib/study/contracts";
import { validMeasurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { auditMeasurements } from "@/research/measurement-audit";

let directory = "",
  cookie = "",
  visit = "";
const request = (data: unknown, extra: Record<string, string> = {}) =>
  new Request("http://localhost/api/research", {
    method: "POST",
    body: typeof data === "string" ? data : JSON.stringify(data),
    headers: { "content-type": "application/json", cookie, ...extra },
  });
const post = (data: unknown, extra: Record<string, string> = {}) =>
  POST(request(data, { "x-study-visit": visit, ...extra }));
const send = (path: Parameters<typeof studyRequest>[1], data: unknown = {}) =>
  studyRequest(request(data), path);
const all = (table: string) => withStudy(false, (db) => db.prepare("SELECT * FROM " + table).all());
const batch = (studySessionId: string, operationId: string) => ({
  schemaVersion: 1,
  studySessionId,
  operationId,
  batchId: "b1",
  events: [
    { type: "click", target: "search", seq: 1, elapsedMs: 10 },
    { type: "task_complete", durationMs: 500, seq: 2, elapsedMs: 500 },
  ],
});
const packet = (operationId: string) => ({
  version: 2,
  operationId,
  durationMs: 500,
  buckets: [],
  marks: [{ at: 0, kind: "cue", method: "unknown" }],
});
async function open() {
  const res = await send("sessions", { consent: true, version: 1 });
  cookie = res.headers.get("set-cookie")!.split(";")[0];
  return (visit = (await res.json()).studySessionId as string);
}
const task = async (index: number) =>
  (await (await send("tasks", { taskId: STUDY_TASKS[index] })).json()).operation.operationId as string;
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "hp-measure-"));
  cookie = visit = "";
  vi.stubEnv("HUMANPASS_STUDY_DB", join(directory, "local.sqlite"));
  vi.stubEnv("HUMANPASS_MEASUREMENTS", "1");
  vi.stubEnv("HUMANPASS_STUDY_PHASE", "rehearsal");
  vi.stubEnv(
    "HUMANPASS_RISK_POLICY",
    JSON.stringify({ mode: "rules-v1", version: "test", lowBelow: 0.2, verifyAt: 0.5 })
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});
it("migrates V1-only and pre-loss schemas without losing session data", async () => {
  const names = () =>
    withStudy(false, (db) =>
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('study_measurements_v2','study_measurement_cutoffs_v2')"
        )
        .all()
        .map((r) => String(r.name))
        .sort()
    );
  vi.stubEnv("HUMANPASS_MEASUREMENTS", "0");
  const first = await open();
  expect(names()).toEqual([]);
  vi.stubEnv("HUMANPASS_MEASUREMENTS", "1");
  cookie = "";
  const second = await open();
  expect(second).not.toBe(first);
  expect(names()).toEqual(["study_measurement_cutoffs_v2", "study_measurements_v2"]);
  withStudy(false, (db) => {
    const hasLoss = () =>
      db
        .prepare("PRAGMA table_info(study_measurement_cutoffs_v2)")
        .all()
        .some((c) => c.name === "loss");
    expect(hasLoss()).toBe(true);
    db.exec("ALTER TABLE study_measurement_cutoffs_v2 DROP COLUMN loss");
    expect(hasLoss()).toBe(false);
  });
  vi.stubEnv("HUMANPASS_MEASUREMENTS", "0");
  vi.stubEnv("HUMANPASS_MEASUREMENTS", "1");
  const { prepareMeasurements } = await import("@/lib/server/measurement-store");
  withStudy(false, (db) => {
    prepareMeasurements(db);
    expect(
      db
        .prepare("PRAGMA table_info(study_measurement_cutoffs_v2)")
        .all()
        .some((c) => c.name === "loss")
    ).toBe(true);
  });
  expect(
    all("study_sessions")
      .map((r) => String(r.study_session_id))
      .sort()
  ).toEqual([first, second].sort());
});
it("stores only allowlisted measurement loss on missing V2 assess", async () => {
  const session = await open(),
    op0 = await task(0);
  await send("events", batch(session, op0));
  const a0 = await researchRequest(
    request({ operationId: op0 }, { "x-measurement-loss": "timeout" }),
    "assess"
  );
  expect(a0.ok).toBe(true);
  const id0 = (await a0.json()).assessment.assessmentId as string,
    unknown = "arbitrary-unlisted-loss",
    op1 = await task(1),
    a1 = await researchRequest(request({ operationId: op1 }, { "x-measurement-loss": unknown }), "assess");
  expect(a1.ok).toBe(true);
  const id1 = (await a1.json()).assessment.assessmentId as string,
    cuts = all("study_measurement_cutoffs_v2"),
    row0 = cuts.find((r) => r.assessment_id === id0),
    row1 = cuts.find((r) => r.assessment_id === id1);
  expect(cuts).toHaveLength(2);
  expect(Number(row0?.seq)).toBe(0);
  expect(Number(row1?.seq)).toBe(0);
  expect(row0?.loss).toBe("timeout");
  expect(row1?.loss).not.toBe(unknown);
  expect(row1?.loss === null || ["missing", "timeout"].includes(String(row1?.loss))).toBe(true);
});
it("rejects in-flight delayed measurement withdrawn before body finishes", async () => {
  await open();
  const m = packet(await task(0));
  await send("events", batch(visit, m.operationId));
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  const encoder = new TextEncoder(),
    text = JSON.stringify(m),
    pending = POST(
      new Request("http://localhost/api/research", {
        method: "POST",
        body: stream,
        headers: { "content-type": "application/json", cookie, "x-study-visit": visit },
        duplex: "half",
      } as RequestInit)
    );
  controller.enqueue(encoder.encode(text.slice(0, 20)));
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect((await studyRequest(request({}, { "x-study-visit": visit }), "withdraw")).ok).toBe(true);
  controller.enqueue(encoder.encode(text.slice(20)));
  controller.close();
  expect((await pending).ok).toBe(false);
  expect(all("study_measurements_v2")).toEqual([]);
});
it("stores one packet with server seq and receipt time, deduping retries", async () => {
  await open();
  const body = packet(await task(0)),
    rows = () => all("study_measurements_v2");
  if (!enabled() || !validMeasurement(body)) throw new Error("invalid measurement fixture");
  const before = Date.now();
  await send("events", batch(visit, body.operationId));
  expect((await post(body)).ok).toBe(true);
  const first = rows()[0];
  expect(rows()).toHaveLength(1);
  expect(Number(first.seq)).toBeGreaterThan(0);
  expect(Number(first.received_at_ms)).toBeGreaterThanOrEqual(before);
  expect(Number(first.received_at_ms)).toBeLessThanOrEqual(Date.now());
  expect(JSON.parse(String(first.summary))).toEqual(summarize(body));
  expect((await post(body)).ok).toBe(true);
  expect((await post({ ...body, durationMs: 600 })).ok).toBe(false);
  expect(rows()).toEqual([first]);
});
it("rejects oversized, extra, forbidden and foreign writes", async () => {
  await open();
  const body = packet(await task(0));
  expect((await post("x".repeat(70000))).ok).toBe(false);
  for (const bad of [{ ...body, extra: 1 }, { ...body, seq: 9 }, packet("foreign-op")])
    expect((await post(bad)).ok).toBe(false);
  expect((await post(body, { host: "study.example" })).ok).toBe(false);
  vi.stubEnv("HUMANPASS_MEASUREMENTS", "0");
  expect(enabled()).toBe(false);
  expect((await post(body)).ok).toBe(false);
  vi.stubEnv("HUMANPASS_MEASUREMENTS", "1");
  await open();
  expect((await post(body)).ok).toBe(false);
  expect(all("study_measurements_v2")).toEqual([]);
});
it("stores cutoffs, closes after assess, audits and preserves V1 score", async () => {
  const session = await open(),
    op0 = await task(0),
    body = packet(op0);
  expect((await post(body)).ok).toBe(false);
  expect((await send("tasks", { taskId: STUDY_TASKS[1] })).ok).toBe(false);
  expect((await send("events", batch(session, op0))).ok).toBe(true);
  expect((await post(body)).ok).toBe(true);
  expect((await post({ ...body, durationMs: 700 })).ok).toBe(false);
  const a0 = await researchRequest(request({ operationId: op0 }), "assess");
  expect(a0.ok).toBe(true);
  const assessment0 = (await a0.json()).assessment,
    seq = Number(all("study_measurements_v2")[0].seq);
  expect(assessment0.automationScore).toBeCloseTo(0.3, 10);
  expect((await post({ ...body, durationMs: 800 })).ok).toBe(false);
  const run = () => {
    try {
      return { threw: false, value: withStudy(false, (db) => auditMeasurements(db, session)) };
    } catch {
      return { threw: true, value: null };
    }
  };
  const clean = run();
  expect(clean.threw).toBe(false);
  expect(clean.value).toHaveLength(1);
  withStudy(false, (db) => db.exec("UPDATE study_measurements_v2 SET summary='{\"tampered\":true}'"));
  expect(run().threw).toBe(true);
  const op1 = await task(1),
    a1 = await researchRequest(request({ operationId: op1 }), "assess");
  expect(a1.ok).toBe(true);
  const assessmentId1 = (await a1.json()).assessment.assessmentId as string;
  const cuts = all("study_measurement_cutoffs_v2");
  expect(cuts).toHaveLength(2);
  expect(Number(cuts.find((r) => r.assessment_id === assessment0.assessmentId)?.seq)).toBe(seq);
  expect(Number(cuts.find((r) => r.assessment_id === assessmentId1)?.seq)).toBe(0);
  expect((await post(packet(op1))).ok).toBe(false);
});
it("cascades withdrawal deletion and rejects delayed writes", async () => {
  await open();
  const body = packet(await task(0));
  await send("events", batch(visit, body.operationId));
  expect((await post(body)).ok).toBe(true);
  await researchRequest(request({ operationId: body.operationId }), "assess");
  expect(all("study_measurement_cutoffs_v2")).toHaveLength(1);
  expect((await studyRequest(request({}, { "x-study-visit": visit }), "withdraw")).ok).toBe(true);
  expect([all("study_measurements_v2"), all("study_measurement_cutoffs_v2")]).toEqual([[], []]);
  expect((await post(body)).ok).toBe(false);
  expect(all("study_measurements_v2")).toEqual([]);
});
it("rejects duplicate task over combined observation limit with stored V2", async () => {
  const session = await open(),
    op = await task(0),
    body = packet(op);
  await send("events", batch(session, op));
  expect((await post(body)).ok).toBe(true);
  expect((await send("tasks", { taskId: STUDY_TASKS[0] })).ok).toBe(true);
  withStudy(false, (db) => {
    const row = db.prepare("SELECT visit_json FROM study_sessions WHERE study_session_id=?").get(session);
    if (!row) throw new Error("missing session");
    const data = JSON.parse(String(row.visit_json)) as { observations: unknown[] };
    const seed = data.observations[0];
    data.observations = Array.from({ length: 511 }, () => seed);
    db.prepare("UPDATE study_sessions SET visit_json=? WHERE study_session_id=?").run(
      JSON.stringify(data),
      session
    );
  });
  const res = await send("tasks", { taskId: STUDY_TASKS[0] });
  expect(res.status).toBe(429);
  expect((await res.json()).error).toBe("VISIT_LIMIT");
});
it("rejects duplicate task over 1 MiB with inflated stored V2", async () => {
  const session = await open(),
    op = await task(0),
    body = packet(op);
  await send("events", batch(session, op));
  expect((await post(body)).ok).toBe(true);
  const payload = JSON.stringify("x".repeat(1024 * 1024 - 2));
  withStudy(false, (db) => {
    db.prepare("UPDATE study_measurements_v2 SET payload=? WHERE study_session_id=?").run(payload, session);
  });
  const res = await send("tasks", { taskId: STUDY_TASKS[0] });
  expect(res.status).toBe(429);
  expect((await res.json()).error).toBe("VISIT_LIMIT");
});
it("dedupes concurrent assess with fixed clock, freezes cutoffs and rejects late V2", async () => {
  const session = await open(),
    op0 = await task(0),
    body = packet(op0);
  await send("events", batch(session, op0));
  expect((await post(body)).ok).toBe(true);
  const fixedNow = Date.now(),
    spy = vi.spyOn(Date, "now").mockReturnValue(fixedNow);
  try {
    const res = await Promise.all(
      Array.from({ length: 3 }, () => researchRequest(request({ operationId: op0 }), "assess"))
    );
    expect(res.every((r) => r.ok)).toBe(true);
    const ids = await Promise.all(res.map(async (r) => (await r.json()).assessment.assessmentId as string));
    expect(new Set(ids).size).toBe(1);
    expect(all("study_decisions_v1")).toHaveLength(1);
    const seq = Number(all("study_measurements_v2")[0].seq),
      cuts = all("study_measurement_cutoffs_v2");
    expect(cuts).toHaveLength(1);
    expect(Number(cuts[0].seq)).toBe(seq);
    const op1 = await task(1),
      a1 = await researchRequest(request({ operationId: op1 }), "assess");
    expect(a1.ok).toBe(true);
    const id1 = (await a1.json()).assessment.assessmentId as string;
    expect((await post(packet(op1))).ok).toBe(false);
    expect((await post({ ...body, durationMs: 900 })).ok).toBe(false);
    const after = all("study_measurement_cutoffs_v2");
    expect(after).toHaveLength(2);
    expect(Number(after.find((r) => r.assessment_id === ids[0])?.seq)).toBe(seq);
    expect(Number(after.find((r) => r.assessment_id === id1)?.seq)).toBe(0);
    expect(all("study_decisions_v1")).toHaveLength(2);
    expect(all("study_measurements_v2")).toHaveLength(1);
  } finally {
    spy.mockRestore();
  }
});
it("withdraws one visit without touching another and rejects delayed V2", async () => {
  const s1 = await open(),
    op1 = await task(0),
    body1 = packet(op1),
    cookie1 = cookie;
  await send("events", batch(s1, op1));
  expect((await post(body1)).ok).toBe(true);
  const a1 = await researchRequest(request({ operationId: op1 }), "assess");
  expect(a1.ok).toBe(true);
  const id1 = (await a1.json()).assessment.assessmentId as string;
  cookie = "";
  const s2 = await open(),
    op2 = await task(0),
    body2 = packet(op2);
  await send("events", batch(s2, op2));
  expect((await post(body2)).ok).toBe(true);
  const a2 = await researchRequest(request({ operationId: op2 }), "assess");
  expect(a2.ok).toBe(true);
  const id2 = (await a2.json()).assessment.assessmentId as string,
    stored = all("study_measurements_v2");
  expect(stored).toHaveLength(2);
  expect(all("study_measurement_cutoffs_v2")).toHaveLength(2);
  expect((await studyRequest(request({}, { cookie: cookie1, "x-study-visit": s1 }), "withdraw")).ok).toBe(
    true
  );
  expect(all("study_measurements_v2")).toEqual(stored.filter((r) => r.study_session_id === s2));
  const cuts = all("study_measurement_cutoffs_v2");
  expect(cuts).toHaveLength(1);
  expect(cuts[0].assessment_id).toBe(id2);
  expect(cuts.some((r) => r.assessment_id === id1)).toBe(false);
  expect(all("study_decisions_v1")).toHaveLength(1);
  expect((await post(body1, { cookie: cookie1, "x-study-visit": s1 })).ok).toBe(false);
  expect((await post({ ...body1, durationMs: 600 }, { cookie: cookie1, "x-study-visit": s1 })).ok).toBe(
    false
  );
  expect(all("study_measurements_v2")).toHaveLength(1);
  expect((await send("tasks", { taskId: STUDY_TASKS[1] })).ok).toBe(true);
});
it("rejects malformed summary, wrong seq, wrong version and missing record on replay", async () => {
  const session = await open(),
    op = await task(0),
    body = packet(op);
  await send("events", batch(session, op));
  expect((await post(body)).ok).toBe(true);
  expect((await researchRequest(request({ operationId: op }), "assess")).ok).toBe(true);
  const run = () => {
    try {
      withStudy(false, (db) => auditMeasurements(db, session));
      return true;
    } catch {
      return false;
    }
  };
  const original = all("study_measurements_v2")[0],
    exec = (sql: string, ...args: (string | number)[]) =>
      withStudy(false, (db) => db.prepare(sql).run(...args)),
    reset = () => {
      exec(
        "UPDATE study_measurements_v2 SET seq=?, summary=?, payload=? WHERE study_session_id=?",
        Number(original.seq),
        String(original.summary),
        String(original.payload),
        session
      );
      expect(run()).toBe(true);
    };
  expect(run()).toBe(true);
  exec("UPDATE study_measurements_v2 SET summary=? WHERE study_session_id=?", '{"tampered":true}', session);
  expect(run()).toBe(false);
  reset();
  exec("UPDATE study_measurements_v2 SET seq=? WHERE study_session_id=?", Number(original.seq) + 10, session);
  expect(run()).toBe(false);
  reset();
  exec(
    "UPDATE study_measurements_v2 SET payload=? WHERE study_session_id=?",
    JSON.stringify({ ...body, version: 1 }),
    session
  );
  expect(run()).toBe(false);
  reset();
  exec("DELETE FROM study_measurements_v2 WHERE study_session_id=?", session);
  expect(run()).toBe(false);
});
