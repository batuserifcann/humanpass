import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { studyRequest, withStudy } from "@/lib/server/study-store";
import { researchRequest } from "@/lib/server/research-http";
import { STUDY_TASKS } from "@/lib/study/contracts";

let directory: string, cookie: string, visit: string;
const request = (data: unknown, auth = cookie) =>
  new Request("http://localhost/api/research", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: auth },
    body: JSON.stringify(data),
  });
const send = (path: Parameters<typeof studyRequest>[1], data = {} as unknown) =>
  studyRequest(request(data), path);
const withdraw = () => {
  const req = request({});
  req.headers.set("X-Study-Visit", visit);
  return studyRequest(req, "withdraw");
};
const consent = { consent: true, version: 1 };
const records = () => withStudy(false, (db) => db.prepare("SELECT * FROM study_sessions").all());
async function open() {
  const result = await send("sessions", consent);
  expect(result.status).toBe(201);
  cookie = result.headers.get("set-cookie")!.split(";")[0];
  expect(result.headers.get("set-cookie")).toContain("HttpOnly");
  visit = (await result.json()).studySessionId;
  return visit;
}
async function task(index: number) {
  const response = await send("tasks", { taskId: STUDY_TASKS[index] });
  expect(response.status).toBe(200);
  return (await response.json()).operation.operationId;
}
function batch(studySessionId: string, operationId: string) {
  return {
    schemaVersion: 1,
    studySessionId,
    operationId,
    batchId: "batch1",
    events: [
      { type: "click", target: "search", seq: 1, elapsedMs: 10 },
      { type: "task_complete", durationMs: 500, seq: 2, elapsedMs: 500 },
    ],
  };
}
beforeEach(() => {
  cookie = "";
  directory = mkdtempSync(join(tmpdir(), "hp-unit-"));
  vi.stubEnv("HUMANPASS_STUDY_DB", join(directory, "local.sqlite"));
  vi.stubEnv(
    "HUMANPASS_RISK_POLICY",
    JSON.stringify({ mode: "rules-v1", version: "test", lowBelow: 0.2, verifyAt: 0.5 })
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

describe("P04 visit store", () => {
  it("requires explicit consent before creating a file and rejects labels", async () => {
    for (const data of [{}, { ...consent, consent: false }, { ...consent, origin: "human" }])
      expect((await send("sessions", data)).status).toBe(400);
    expect(existsSync(process.env.HUMANPASS_STUDY_DB!)).toBe(false);
    expect((await send("events")).status).toBe(401);
  });
  it("rejects skip, wrong visit, time drift, extra fields, missing sequence and sampling bursts", async () => {
    const sid = await open();
    expect((await send("tasks", { taskId: STUDY_TASKS[1] })).status).toBe(409);
    const input = batch(sid, await task(0));
    for (const data of [
      { ...input, studySessionId: "foreign" },
      { ...input, origin: "human" },
      { ...input, events: [input.events[1]] },
      { ...input, events: [{ ...input.events[0], text: "sensitive" }] },
      { ...input, events: [{ ...input.events[0], elapsedMs: 60_000 }] },
      { ...input, events: [1, 2].map((seq) => ({ type: "scroll", delta: 1, seq, elapsedMs: seq })) },
    ])
      expect((await send("events", data)).status).toBe(400);
    expect((await send("events", "x".repeat(65536))).status).toBe(413);
    expect(records()[0].rejected).toBe(7);
    expect(records()[0].visit_json).not.toContain("sensitive");
    expect((await send("events", input)).status).toBe(200);
  });
  it("reopens persisted data, observes retries once and cascades deletion", async () => {
    const input = batch(await open(), await task(0));
    const result = await Promise.all([send("events", input), send("events", input)]);
    expect((await Promise.all(result.map((r) => r.json()))).map((r) => r.outcome).sort()).toEqual([
      "accepted",
      "duplicate",
    ]);
    expect((await send("events", { ...input, events: [input.events[0]] })).status).toBe(400);
    expect(JSON.parse(String(records()[0].visit_json)).batches).toEqual([input]);
    expect((await researchRequest(request({ operationId: input.operationId }), "assess")).status).toBe(200);
    expect((await send("events", input)).status).toBe(409);
    expect((await withdraw()).status).toBe(200);
    expect(records()).toHaveLength(0);
    expect((await send("events", input)).status).toBe(403);
  });
});

import { stepUp } from "@/lib/server/step-up-store";

async function challenge() {
  const sid = await open();
  let operationId = "",
    assessmentId = "";
  for (const index of [0, 1, 2]) {
    operationId = await task(index);
    if (index < 2) {
      const input = batch(sid, operationId);
      input.batchId += index;
      input.events.forEach((e) => {
        e.seq += index * 2;
        e.elapsedMs += index * 500;
      });
      expect((await send("events", input)).status).toBe(200);
    }
    const data = index < 2 ? { operationId } : { operationId, optionId: "a" };
    const { assessment } = await (await researchRequest(request(data), "assess")).json();
    expect(assessment.state).toBe(index < 2 ? "needs_verification" : "insufficient_evidence");
    assessmentId = assessment.assessmentId;
  }
  const action = { operationId, assessmentId, optionId: "a" };
  const { left, right, nonce } = await (await stepUp(request(action), "start")).json();
  return { action, proof: { ...action, nonce, answer: String(left + right) } };
}

it("binds the grant to one operation and consumes it exactly once", async () => {
  const { action, proof } = await challenge();
  const verify = (data: unknown) => stepUp(request(data), "verify");
  expect((await verify({ ...proof, optionId: "b" })).status).toBe(409);
  expect((await verify({ ...proof, nonce: "bad" })).status).toBe(403);
  const { grant } = await (await verify(proof)).json();
  expect((await verify(proof)).status).toBe(403);
  expect(
    withStudy(false, (db) => db.prepare("SELECT grant_hash FROM study_grants").get()?.grant_hash)
  ).not.toBe(grant);
  const vote = () => researchRequest(request({ ...action, grant }), "actions");
  expect((await Promise.all([vote(), vote()])).map((r) => r.status).sort()).toEqual([201, 409]);
  await withdraw();
  expect(withStudy(false, (db) => db.prepare("SELECT * FROM study_grants").all())).toEqual([]);
});
it("persists the attempt limit and prevents challenge resets", async () => {
  const { action, proof } = await challenge();
  for (const remaining of [2, 1, 0])
    expect(await (await stepUp(request({ ...proof, answer: "0" }), "verify")).json()).toMatchObject({
      remaining,
    });
  expect((await stepUp(request(proof), "verify")).status).toBe(403);
  expect((await stepUp(request(action), "start")).status).toBe(409);
});
it("rejects expired challenges and other sessions", async () => {
  const { proof } = await challenge();
  const first = cookie;
  await open();
  expect((await stepUp(request(proof), "verify")).status).toBe(403);
  withStudy(false, (db) => db.exec("UPDATE study_decisions_v1 SET expires_at_ms=1"));
  expect((await stepUp(request(proof, first), "verify")).status).toBe(410);
});

import { GET } from "@/app/api/research/decisions/route";
it("limits review to the active non-blind session, validates filters and hashes", async () => {
  await challenge();
  const get = (query = "") =>
    GET(new Request("http://localhost/api/research/decisions" + query, { headers: { cookie } }));
  expect((await get()).status).toBe(403);
  vi.stubEnv("HUMANPASS_REVIEW", "local");
  expect((await (await get("?state=insufficient_evidence")).json()).total).toBe(1);
  expect((await get("?page=-1")).status).toBe(400);
  vi.stubEnv("HUMANPASS_BLIND", "1");
  expect((await get()).status).toBe(403);
  vi.stubEnv("HUMANPASS_BLIND", "0");
  withStudy(false, (db) => db.exec("UPDATE study_decisions_v1 SET decision_hash='broken'"));
  expect((await get()).status).toBe(503);
  await open();
  expect((await (await get()).json()).total).toBe(0);
});

it("recognizes the original loopback Host but rejects a different port", async () => {
  for (const port of [3116, 3117]) {
    const req = new Request("http://localhost:3116/api/research/sessions", {
      method: "POST",
      body: JSON.stringify(consent),
      headers: {
        origin: "http://127.0.0.1:" + port,
        host: "127.0.0.1:3116",
        "content-type": "application/json",
      },
    });
    expect((await studyRequest(req, "sessions")).status).toBe(port === 3116 ? 201 : 403);
  }
});

import { snapshot } from "@/research/snapshot";
import { DatabaseSync } from "node:sqlite";
it("exports a consistent P07A slice without auth, grant or raw interaction data", async () => {
  await challenge();
  const db = new DatabaseSync(process.env.HUMANPASS_STUDY_DB!, { readOnly: true });
  try {
    const data = snapshot(db);
    expect(data.source).toBe("rehearsal");
    expect(data.records[0].tasks.map((t) => t?.eligible)).toEqual([true, true, false]);
    expect(JSON.stringify(data)).not.toMatch(/grant_hash|session_hash|nonce|elapsedMs|cookie/);
    await withdraw();
    expect(snapshot(db).records).toHaveLength(0);
  } finally {
    db.close();
  }
});

it("does not promote rehearsal data or withdraw another tab's newer visit", async () => {
  const sid = await open();
  await open();
  expect((await send("withdraw")).status).toBe(400);
  vi.stubEnv("HUMANPASS_REVIEW", "local");
  const get = (id: string) =>
    GET(
      new Request("http://localhost/api/research/decisions", {
        headers: { cookie, "X-Study-Visit": id },
      })
    );
  expect((await get(sid)).status).toBe(403);
  expect(await (await get(visit)).json()).toMatchObject({ studySessionId: visit, total: 0 });
  const old = request({});
  old.headers.set("X-Study-Visit", sid);
  expect((await studyRequest(old, "withdraw")).status).toBe(403);
  vi.stubEnv("HUMANPASS_STUDY_PHASE", "main");
  expect((await send("sessions", consent)).status).toBe(403);
  vi.stubEnv("HUMANPASS_PROTOCOL_RECORD", "unit-test");
  expect((await send("sessions", consent)).status).toBe(409);
  expect(records()).toHaveLength(2);
});

it.each(["pilot", "main", "holdout"])("keeps %s closed even with archived protocol settings", async (phase) => {
  vi.stubEnv("HUMANPASS_STUDY_PHASE", phase);
  vi.stubEnv("HUMANPASS_PROTOCOL_RECORD", "archived");
  vi.stubEnv("HUMANPASS_BLIND", "1");
  const response = await send("sessions", consent);
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "FIELD_STUDY_CLOSED" });
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(existsSync(process.env.HUMANPASS_STUDY_DB!)).toBe(false);
});

it("allows a local rehearsal but refuses public hosts before storing a visit", async () => {
  for (const host of ["study.example", "localhost.example", "127.0.0.1:3115"]) {
    const req = request(consent);
    req.headers.set("host", host);
    expect((await studyRequest(req, "sessions")).status).toBe(403);
  }
  expect(existsSync(process.env.HUMANPASS_STUDY_DB!)).toBe(false);
  await open();
  expect(records()).toHaveLength(1);
});

import { audit, policy, schedule, summarize, type Result } from "@/research/automation";
import { plan } from "@/research/runners/scripted";

it("isolates benchmark sessions from manual rehearsals in both directions", async () => {
  const req = () => {
    const r = request(consent);
    r.headers.set("x-hp-benchmark", "local-only");
    return r;
  };
  expect((await studyRequest(req(), "sessions")).status).toBe(403);
  vi.stubEnv("HUMANPASS_BENCH_ID", "local-only");
  expect((await send("sessions", consent)).status).toBe(403);
  expect((await studyRequest(req(), "sessions")).status).toBe(201);
  expect(records()).toHaveLength(1);
});

it("replays stored decisions and checks the consumed grant even for missing evidence", async () => {
  vi.stubEnv("HUMANPASS_RISK_POLICY", JSON.stringify(policy));
  const { action, proof } = await challenge();
  const { grant } = await (await stepUp(request(proof), "verify")).json();
  expect((await researchRequest(request({ ...action, grant }), "actions")).status).toBe(201);
  const c = schedule[0];
  const run = { source: "rehearsal", controllerGroupId: c.family, seed: c.seed, origin: "scripted_bot",
    status: "completed", studySessionId: visit, taskVersion: 1, costUSD: 0, steps: plan.map(action => ({ action })) };
  withStudy(false, db => {
    const seen = new Set<string>();
    const result = audit(db, c, run, seen);
    expect(result.tasks.map(t => t.state)).toEqual(["needs_verification", "needs_verification", "insufficient_evidence"]);
    expect(result).toMatchObject({ vote: true, stepUp: true });
    expect(() => audit(db, c, run, seen)).toThrow("SESSION_MISMATCH");
    for (const change of [{ origin: "human" }, { origin: "ai_agent" }, { source: "main" }, { seed: -1 }])
      expect(() => audit(db, c, { ...run, ...change }, new Set())).toThrow("RUN_MISMATCH");
    db.exec("DELETE FROM study_grants");
    expect(() => audit(db, c, run, new Set())).toThrow("MISSING_GRANT");
    db.exec("UPDATE study_decisions_v1 SET decision_hash='changed'");
    expect(() => audit(db, c, run, new Set())).toThrow("DECISION_MISMATCH");
  });
});

it("keeps failed runs in the fixed denominator without assigning scores to missing decisions", () => {
  const results: Result[] = schedule.map(c => ({ ...c, completed: false, tasks: [], vote: false, stepUp: false }));
  expect(summarize(results).total).toMatchObject({ visits: 20, completed: 0, expected: 60, decisions: 0,
    low_risk: 0, insufficient_evidence: 0, medianDurationMs: null });
  expect(() => summarize(results.slice(1))).toThrow("INCOMPLETE_SCHEDULE");
  expect(() => summarize(results.map(() => results[0]))).toThrow("INCOMPLETE_SCHEDULE");
});
