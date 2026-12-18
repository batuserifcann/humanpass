import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { createFixture, evidence, issueFixtureGrant } from "../fixtures/research-db";

async function call(file: string, ...args: string[]) {
  const { stdout } = await promisify(execFile)(process.execPath, [
    "-r", "ts-node/register/transpile-only", "-r", "tsconfig-paths/register",
    "tests/fixtures/research-process.ts", file, ...args,
  ], { env: { ...process.env, TS_NODE_PROJECT: "scripts/tsconfig.research.json" }, timeout: 10000 });
  return JSON.parse(stdout);
}

it("freezes the decision across process restarts and consumes the grant once across processes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hp-restart-"));
  try {
    const file = join(dir, "synthetic.sqlite");
    createFixture(file).close();
    const first = await call(file);
    expect(first).toMatchObject({ status: 200, body: { assessment: { state: "needs_verification" } } });
    const id = first.body.assessment.assessmentId;
    const db = new DatabaseSync(file);
    try {
      issueFixtureGrant(db);
      db.prepare("UPDATE study_operation_evidence_v1 SET evidence_json=? WHERE operation_id='op-003'")
        .run(JSON.stringify(evidence(2500)));
    } finally {
      db.close();
    }
    expect(await call(file)).toEqual(first);
    const race = await Promise.all([call(file, id), call(file, id)]);
    expect(race.map(r => r.status).sort()).toEqual([201, 409]);
    expect(await call(file, id)).toMatchObject({ status: 409, body: { error: "ALREADY_COMMITTED" } });
    const final = new DatabaseSync(file, { readOnly: true });
    try {
      expect(final.prepare("SELECT assessment_id FROM study_vote_commits_v1").all()).toEqual([{ assessment_id: id }]);
      expect(final.prepare("SELECT consumed_at_ms FROM study_grants").get()?.consumed_at_ms).toBeTypeOf("number");
    } finally {
      final.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 45000);
