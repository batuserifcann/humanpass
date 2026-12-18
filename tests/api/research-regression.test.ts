import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as assess } from "@/app/api/research/assess/route";
import { POST as commit } from "@/app/api/research/actions/route";
import { digest, OPERATION_TTL_MS } from "@/lib/study/operation";
import { cookie, grant, createFixture, evidence, issueFixtureGrant, testPolicy } from "../fixtures/research-db";

let dir: string, file: string, db: DatabaseSync;
const vote = { operationId: "op-003", optionId: "a" };
function request(body: unknown, session = cookie, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/research", {
    method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", cookie: "hp_study=" + session, ...headers },
  });
}
function update(value: unknown) {
  db.prepare("UPDATE study_operation_evidence_v1 SET evidence_json=? WHERE operation_id='op-003'")
    .run(JSON.stringify(value));
}
async function start() {
  const response = await assess(request(vote));
  expect(response.status).toBe(200);
  const { assessment } = await response.json();
  return { ...vote, assessmentId: assessment.assessmentId };
}
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "hp-study-"));
  file = join(dir, "fixture.sqlite");
  db = createFixture(file);
  vi.stubEnv("HUMANPASS_STUDY_DB", file);
  vi.stubEnv("HUMANPASS_RISK_POLICY", testPolicy);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("P13 / P14 / P20 / P21 · server-side research flow", () => {
  it("assesses each task but commits only a bound sample vote", async () => {
    for (const [operationId, state] of [["op-001", "low_risk"], ["op-002", "needs_verification"]]) {
      const response = await assess(request({ operationId }));
      const { assessment } = await response.json();
      expect(assessment).toMatchObject({ operationId, state, modelVersion: "rules-v1" });
      expect((await commit(request({ ...vote, operationId, assessmentId: assessment.assessmentId }))).status).toBe(403);
    }
    const action = await start();
    expect((await commit(request(action))).status).toBe(403);
    issueFixtureGrant(db);
    const response = await commit(request({ ...action, grant }));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await commit(request({ ...action, grant }))).status).toBe(409);
    expect(db.prepare("SELECT * FROM study_vote_commits_v1").all()).toHaveLength(1);
    expect(db.prepare("SELECT COUNT(*) AS n FROM study_decisions_v1").get()?.n).toBe(3);
    expect(JSON.stringify(db.prepare("SELECT * FROM study_grants").all())).not.toContain(grant);
  });

  it("handles competing commits exactly once and preserves the result across reopened connections", async () => {
    update(evidence(2000));
    const action = await start();
    const results = await Promise.all([commit(request(action)), commit(request(action))]);
    expect(results.map(r => r.status).sort()).toEqual([201, 409]);
    db.close();
    db = new DatabaseSync(file);
    expect(db.prepare("SELECT option_id FROM study_vote_commits_v1").all()).toEqual([{ option_id: "a" }]);
    expect((await commit(request(action))).status).toBe(409);
  });

  it("rolls grant consumption back with the vote on a storage failure", async () => {
    const action = { ...await start(), grant };
    issueFixtureGrant(db);
    db.exec("CREATE TRIGGER stop BEFORE INSERT ON study_vote_commits_v1 BEGIN SELECT RAISE(ABORT, 'fixture'); END;");
    const failed = await commit(request(action));
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain("fixture");
    expect(db.prepare("SELECT consumed_at_ms FROM study_grants").get()?.consumed_at_ms).toBeNull();
    db.exec("DROP TRIGGER stop");
    expect((await commit(request(action))).status).toBe(201);
  });

  it("rejects mismatched payload, grant, assessment, operation and session", async () => {
    const action = { ...await start(), grant };
    issueFixtureGrant(db);
    for (const patch of [{ optionId: "b" }, { assessmentId: "other" }, { operationId: "missing" },
      { grant: grant + "x" }]) {
      expect([403, 409]).toContain((await commit(request({ ...action, ...patch }))).status);
    }
    expect((await commit(request(action, cookie + "x"))).status).toBe(403);
    db.prepare("UPDATE study_grants SET binding_hash=?").run(digest("other"));
    expect((await commit(request(action))).status).toBe(403);
    expect(db.prepare("SELECT consumed_at_ms FROM study_grants").get()?.consumed_at_ms).toBeNull();
  });

  it.each(["invalid", 1e20, Date.now() + 60_000.5])("rejects a malformed grant expiry %s", async expires => {
    const action = { ...await start(), grant };
    issueFixtureGrant(db);
    db.prepare("UPDATE study_grants SET expires_at_ms=?").run(expires);
    expect((await commit(request(action))).status).toBe(403);
    expect(db.prepare("SELECT consumed_at_ms FROM study_grants").get()?.consumed_at_ms).toBeNull();
    expect(db.prepare("SELECT * FROM study_vote_commits_v1").all()).toHaveLength(0);
  });

  it("rejects expired grants and expired decisions even on retry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const action = { ...await start(), grant };
    issueFixtureGrant(db, Date.now());
    expect((await commit(request(action))).status).toBe(403);
    vi.setSystemTime(Date.now() + OPERATION_TTL_MS);
    expect((await commit(request(action))).status).toBe(410);
    expect((await assess(request(vote))).status).toBe(410);
  });

  it("freezes missing evidence even after late receipts, disallowing a grantless vote", async () => {
    update(evidence(null));
    const first = await (await assess(request(vote))).json();
    expect(first.assessment).toMatchObject({ state: "insufficient_evidence", automationScore: null });
    update(evidence(2000));
    expect(await (await assess(request(vote))).json()).toEqual(first);
    expect((await assess(request({ ...vote, optionId: "b" }))).status).toBe(409);
    expect((await commit(request({ ...vote, assessmentId: first.assessment.assessmentId }))).status).toBe(403);
  });

  it("does not authorize after consent withdrawal and cascades session deletion", async () => {
    const action = await start();
    db.exec("UPDATE study_sessions SET consent_active=0");
    expect((await commit(request(action))).status).toBe(403);
    expect((await assess(request(vote))).status).toBe(403);
    db.exec("DELETE FROM study_sessions");
    expect(db.prepare("SELECT * FROM study_decisions_v1").all()).toHaveLength(0);
    expect((await assess(request(vote))).status).toBe(403);
  });

  it("rejects a corrupt persisted decision and an unavailable grant store", async () => {
    const action = await start();
    db.exec("DROP TABLE study_grants");
    expect((await commit(request({ ...action, grant }))).status).toBe(503);
    db.exec("UPDATE study_decisions_v1 SET decision_json=json_set(decision_json, '$.state', 'low_risk')");
    expect((await commit(request(action))).status).toBe(503);
    expect(db.prepare("SELECT * FROM study_vote_commits_v1").all()).toHaveLength(0);
  });

  it("abstains on corrupt evidence and never borrows a decision from a second valid session", async () => {
    db.exec("UPDATE study_operation_evidence_v1 SET evidence_json = '{'");
    const { assessment } = await (await assess(request(vote))).json();
    expect(assessment).toMatchObject({ state: "insufficient_evidence", automationScore: null });
    const other = cookie + "second";
    db.prepare("INSERT INTO study_sessions VALUES ('other', ?, 1, ?)").run(digest(other), Date.now() + 10_000);
    db.prepare("INSERT INTO study_operation_evidence_v1 VALUES ('other', ?, 'sample_vote', 1, 1, ?)")
      .run(vote.operationId, JSON.stringify(evidence(2000)));
    issueFixtureGrant(db);
    const action = { ...vote, grant, assessmentId: assessment.assessmentId };
    expect((await commit(request(action, other))).status).toBe(409);
    expect((await commit(request(action))).status).toBe(201);
    db.exec("DELETE FROM study_sessions");
    expect(db.prepare("SELECT * FROM study_vote_commits_v1").all()).toHaveLength(0);
  });

  it("never trusts client evidence, labels, session ids, decisions or wallet proofs", async () => {
    expect((await assess(request(vote, ""))).status).toBe(401);
    for (const field of ["origin", "automationScore", "evidence", "studySessionId", "isHuman", "wallet", "state"]) {
      expect((await assess(request({ ...vote, [field]: true }))).status).toBe(400);
    }
    expect((await assess(request({ ...vote, optionId: "invalid" }))).status).toBe(400);
    expect((await assess(request({ operationId: vote.operationId }))).status).toBe(400);
    expect((await assess(request(vote, cookie, { origin: "https://other.invalid" }))).status).toBe(403);
    expect((await assess(request(vote, cookie, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await assess(request("x".repeat(2049)))).status).toBe(413);
  });

  it("fails closed without a policy, with a broken export or with no store", async () => {
    for (const policy of [undefined, "{"]) {
      vi.stubEnv("HUMANPASS_RISK_POLICY", policy);
      const { assessment } = await (await assess(request(vote))).json();
      expect(assessment).toMatchObject({ state: "insufficient_evidence", automationScore: null,
        reasonCodes: ["model_unavailable"] });
      expect((await commit(request({ ...vote, assessmentId: assessment.assessmentId }))).status).toBe(403);
      db.exec("DELETE FROM study_decisions_v1");
    }
    vi.stubEnv("HUMANPASS_STUDY_DB", undefined);
    expect((await assess(request(vote))).status).toBe(503);
    expect((await commit(request({ ...vote, assessmentId: "other" }))).status).toBe(503);
  });
});
