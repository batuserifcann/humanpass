import { DatabaseSync } from "node:sqlite";
import { digest } from "@/lib/study/operation";
import type { Evidence } from "@/lib/risk/types";

// Only a test producer for the planned P04, P09/P11 and P15 interfaces.
export const cookie = "synthetic-session-".padEnd(48, "s");
export const grant = "synthetic-grant-".padEnd(48, "g");
export const testPolicy = JSON.stringify({ version: "fixture", mode: "rules-v1", lowBelow: 0.2, verifyAt: 0.5 });

export function evidence(durationMs: number | null): Evidence {
  return {
    featureVersion: "study-v1", integrity: "ok",
    features: { durationMs, requestCount: 2, failedCount: 0, duplicateCount: 0 },
    evidenceWindow: {
      browserSeq: durationMs === null ? null : { first: 10, last: 11 }, serverSeq: { first: 5, last: 6 },
    },
    lastReceivedAtMs: Date.now() - 1,
  };
}

export function createFixture(file: string) {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE study_sessions (
      study_session_id TEXT PRIMARY KEY, session_hash TEXT UNIQUE,
      consent_active INTEGER, expires_at_ms INTEGER
    );
    CREATE TABLE study_operation_evidence_v1 (
      study_session_id TEXT REFERENCES study_sessions ON DELETE CASCADE,
      operation_id TEXT, task_id TEXT, schema_version INTEGER, task_version INTEGER,
      evidence_json TEXT, PRIMARY KEY(study_session_id, operation_id)
    );
    CREATE TABLE study_grants (
      grant_hash TEXT PRIMARY KEY, binding_hash TEXT, expires_at_ms INTEGER, consumed_at_ms INTEGER
    );
  `);
  db.prepare("INSERT INTO study_sessions VALUES ('session-001', ?, 1, ?)").run(digest(cookie), Date.now() + 300_000);
  const insert = db.prepare("INSERT INTO study_operation_evidence_v1 VALUES ('session-001', ?, ?, 1, 1, ?)");
  insert.run("op-001", "catalog_search", JSON.stringify(evidence(2500)));
  insert.run("op-002", "synthetic_form", JSON.stringify(evidence(350)));
  insert.run("op-003", "sample_vote", JSON.stringify(evidence(50)));
  return db;
}

export function issueFixtureGrant(db: DatabaseSync, expires = Date.now() + 60_000) {
  db.prepare(`INSERT INTO study_grants
    SELECT ?, binding_hash, ?, NULL FROM study_decisions_v1 WHERE operation_id = 'op-003'`)
    .run(digest(grant), expires);
}
