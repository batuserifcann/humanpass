import { test, expect } from "@playwright/test";
import { mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { cookie, createFixture, grant, issueFixtureGrant } from "../fixtures/research-db";

test("P20 · actual HTTP and SQLite commit, synthetic P04/P15 inputs", async ({ request }, info) => {
  const file = info.config.metadata.file;
  const directory = dirname(file);
  mkdirSync(directory, { mode: 0o700 });
  const db = createFixture(file);
  try {
    const headers = { cookie: "hp_study=" + cookie };
    const vote = { operationId: "op-003", optionId: "a" };
    const route = "/api/research/assess";
    expect((await request.post(route, { data: vote })).status()).toBe(401);
    for (const [operationId, state] of [["op-001", "low_risk"], ["op-002", "needs_verification"]]) {
      const response = await request.post(route, { headers, data: { operationId } });
      expect(response.status()).toBe(200);
      expect((await response.json()).assessment).toMatchObject({ operationId, state });
    }
    const decision = await request.post(route, { headers, data: vote });
    expect(decision.status()).toBe(200);
    const { assessment } = await decision.json();
    expect(assessment).toMatchObject({ state: "needs_verification", modelVersion: "rules-v1" });
    const data = { ...vote, assessmentId: assessment.assessmentId };
    const action = "/api/research/actions";
    expect((await request.post(action, { headers, data })).status()).toBe(403);
    issueFixtureGrant(db);
    const send = () => request.post(action, { headers, data: { ...data, grant } });
    const responses = await Promise.all([send(), send()]);
    expect(responses.map(r => r.status()).sort()).toEqual([201, 409]);
    const audit = db.prepare(`SELECT decision_json, option_id FROM study_decisions_v1
      JOIN study_vote_commits_v1 USING(assessment_id)`).all();
    expect(audit).toHaveLength(1);
    expect(audit[0].option_id).toBe("a");
    expect(JSON.parse(String(audit[0].decision_json))).toEqual(assessment);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
