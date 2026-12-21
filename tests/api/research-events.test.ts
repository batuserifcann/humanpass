import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { studyRequest, withStudy } from "@/lib/server/study-store";
import { researchRequest } from "@/lib/server/research-http";
import { STUDY_TASKS } from "@/lib/study/contracts";

let directory: string, cookie: string;
const request = (data: unknown, auth = cookie) => new Request("http://localhost/api/research", {
  method: "POST", headers: { "content-type": "application/json", cookie: auth }, body: JSON.stringify(data),
});
const send = (path: Parameters<typeof studyRequest>[1], data = {} as unknown) => studyRequest(request(data), path);
const consent = { consent: true, version: 1 };
const records = () => withStudy(false, db => db.prepare("SELECT * FROM study_sessions").all());
async function open() {
  const result = await send("sessions", consent);
  expect(result.status).toBe(201);
  cookie = result.headers.get("set-cookie")!.split(";")[0];
  expect(result.headers.get("set-cookie")).toContain("HttpOnly");
  return (await result.json()).studySessionId;
}
async function task(index: number) {
  const response = await send("tasks", { taskId: STUDY_TASKS[index] });
  expect(response.status).toBe(200);
  return (await response.json()).operation.operationId;
}
function batch(studySessionId: string, operationId: string) {
  return { schemaVersion: 1, studySessionId, operationId, batchId: "batch1",
    events: [{ type: "click", target: "search", seq: 1, elapsedMs: 10 },
      { type: "task_complete", durationMs: 500, seq: 2, elapsedMs: 500 }] };
}
beforeEach(() => {
  cookie = "";
  directory = mkdtempSync(join(tmpdir(), "hp-unit-"));
  vi.stubEnv("HUMANPASS_STUDY_DB", join(directory, "local.sqlite"));
  vi.stubEnv("HUMANPASS_RISK_POLICY", JSON.stringify({ mode: "rules-v1", version: "test", lowBelow: .2, verifyAt: .5 }));
});
afterEach(() => { vi.unstubAllEnvs(); rmSync(directory, { recursive: true, force: true }); });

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
    for (const data of [{ ...input, studySessionId: "foreign" }, { ...input, origin: "human" },
      { ...input, events: [input.events[1]] }, { ...input, events: [{ ...input.events[0], text: "sensitive" }] },
      { ...input, events: [{ ...input.events[0], elapsedMs: 60_000 }] },
      { ...input, events: [1,2].map(seq => ({ type: "scroll", delta: 1, seq, elapsedMs: seq })) }])
      expect((await send("events", data)).status).toBe(400);
    expect((await send("events", "x".repeat(65536))).status).toBe(413);
    expect(records()[0].rejected).toBe(6);
    expect(records()[0].visit_json).not.toContain("sensitive");
    expect((await send("events", input)).status).toBe(200);
  });
  it("reopens persisted data, observes retries once and cascades deletion", async () => {
    const input = batch(await open(), await task(0));
    const result = await Promise.all([send("events", input), send("events", input)]);
    expect((await Promise.all(result.map(r => r.json()))).map(r => r.outcome).sort()).toEqual(["accepted","duplicate"]);
    expect((await send("events", { ...input, events: [input.events[0]] })).status).toBe(400);
    expect(JSON.parse(String(records()[0].visit_json)).batches).toEqual([input]);
    expect((await researchRequest(request({operationId:input.operationId}), "assess")).status).toBe(200);
    expect((await send("events", input)).status).toBe(409);
    expect((await send("withdraw")).status).toBe(200);
    expect(records()).toHaveLength(0);
    expect((await send("events", input)).status).toBe(403);
  });
});
