import { afterEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { assess } from "@/lib/risk/score";
import { prepareDecisions } from "@/lib/server/research-operations";
import { readFrozenEvidence } from "@/lib/server/risk-v2-evidence";
import { STUDY_SCHEMA_VERSION, type StudyTaskId } from "@/lib/study/contracts";
import {
  bindingHash,
  digest,
  OPERATION_TTL_MS,
  payloadHash,
} from "@/lib/study/operation";
import type { Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";

const openDbs: DatabaseSync[] = [];
let counter = 0;

afterEach(() => {
  for (const db of openDbs.splice(0)) db.close();
});

function setup(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE study_sessions (
      study_session_id TEXT PRIMARY KEY
    ) STRICT;
    CREATE TABLE study_operation_evidence_v1 (
      operation_id TEXT PRIMARY KEY,
      study_session_id TEXT NOT NULL REFERENCES study_sessions(study_session_id) ON DELETE CASCADE
    ) STRICT;
  `);
  prepareDecisions(db);
  db.exec(`
    CREATE TABLE study_measurements_v2 (
      study_session_id TEXT NOT NULL REFERENCES study_sessions ON DELETE CASCADE,
      operation_id TEXT PRIMARY KEY REFERENCES study_operation_evidence_v1 ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      received_at_ms INTEGER NOT NULL,
      payload TEXT NOT NULL,
      summary TEXT NOT NULL,
      UNIQUE (study_session_id, seq)
    ) STRICT;
    CREATE TABLE study_measurement_cutoffs_v2 (
      assessment_id TEXT PRIMARY KEY REFERENCES study_decisions_v1(assessment_id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      loss TEXT
    ) STRICT;
  `);
  openDbs.push(db);
  return db;
}

function makeMeasurement(operationId: string): Measurement {
  return {
    version: 2,
    operationId,
    durationMs: 500,
    buckets: [
      { at: 0, ms: 100, path: 120.5, moves: 4, turns: 1, scroll: 0, travel: 0, scrolls: 0, drag: 0 },
      { at: 100, ms: 100, path: 80, moves: 3, turns: 0, scroll: 0, travel: 0, scrolls: 0, drag: 0 },
    ],
    marks: [
      { at: 10, kind: "press", method: "mouse" },
      { at: 60, kind: "release", method: "mouse" },
      { at: 120, kind: "cue", method: "mouse" },
      { at: 180, kind: "key", method: "keyboard" },
    ],
  };
}

function seedDecision(
  db: DatabaseSync,
  input: {
    session?: string;
    operation?: string;
    assessment?: string;
    assessedAtMs?: number;
    expiresAtMs?: number;
    taskId?: StudyTaskId;
  } = {},
) {
  counter += 1;
  const session = input.session ?? `sess-${counter}`;
  const operation = input.operation ?? `op-${counter}`;
  const assessment = input.assessment ?? `assess-${counter}`;
  const taskId = input.taskId ?? "sample_vote";
  const assessedAtMs = input.assessedAtMs ?? 10_000;
  const expiresAtMs = input.expiresAtMs ?? assessedAtMs + OPERATION_TTL_MS;

  db.prepare("INSERT OR IGNORE INTO study_sessions (study_session_id) VALUES (?)").run(session);
  db
    .prepare(
      "INSERT OR IGNORE INTO study_operation_evidence_v1 (operation_id, study_session_id) VALUES (?, ?)",
    )
    .run(operation, session);

  const base = assess(
    { studySessionId: session, operationId: operation, assessmentId: assessment, assessedAtMs },
    null,
    null,
  );
  const decision = { ...base, assessedAtMs };
  const decisionJson = JSON.stringify(decision);
  const hashPayload = payloadHash("a");
  const binding = {
    studySessionId: session,
    operationId: operation,
    taskId,
    payloadHash: hashPayload,
    assessmentId: assessment,
    expiresAtMs,
  };
  db
    .prepare(
      `INSERT INTO study_decisions_v1
       (study_session_id, operation_id, assessment_id, task_id, payload_hash, binding_hash,
        expires_at_ms, decision_json, decision_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      session,
      operation,
      assessment,
      taskId,
      hashPayload,
      bindingHash(binding),
      expiresAtMs,
      decisionJson,
      digest(decisionJson),
    );

  return { session, operation, assessment, taskId, assessedAtMs, expiresAtMs, decision, decisionJson };
}

function seedCutoff(
  db: DatabaseSync,
  assessmentId: string,
  seq: number,
  loss: string | null = null,
): void {
  db
    .prepare("INSERT INTO study_measurement_cutoffs_v2 (assessment_id, seq, loss) VALUES (?, ?, ?)")
    .run(assessmentId, seq, loss);
}

function seedPacket(
  db: DatabaseSync,
  input: {
    session: string;
    operation: string;
    seq: number;
    receivedAtMs: number;
    measurement?: Measurement;
  },
): Measurement {
  const measurement = input.measurement ?? makeMeasurement(input.operation);
  db
    .prepare(
      `INSERT INTO study_measurements_v2
       (study_session_id, operation_id, seq, received_at_ms, payload, summary)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.session,
      input.operation,
      input.seq,
      input.receivedAtMs,
      JSON.stringify(measurement),
      JSON.stringify(summarize(measurement)),
    );
  return measurement;
}

describe("readFrozenEvidence", () => {
  it("returns frozen packet evidence with exact boundary after expiry and commit", () => {
    const db = setup();
    const d = seedDecision(db, {
      session: "sess-1",
      operation: "op-1",
      assessment: "assess-1",
      assessedAtMs: 10_000,
      expiresAtMs: 10_500,
    });
    seedCutoff(db, d.assessment, 1, null);
    seedPacket(db, {
      session: d.session,
      operation: d.operation,
      seq: 1,
      receivedAtMs: 9_900,
    });

    const result = readFrozenEvidence(db, d.session, d.operation, d.assessment);
    expect(result).not.toBeNull();
    expect(result?.boundary).toEqual({
      studySessionId: d.session,
      operationId: d.operation,
      assessmentId: d.assessment,
      taskId: d.taskId,
      assessedAtMs: 10_000,
      seq: 1,
      loss: null,
      featureVersion: "behavior-v2",
    });
    expect(result?.metrics ?? null).not.toBeNull();

    db
      .prepare(
        "INSERT INTO study_vote_commits_v1 (assessment_id, option_id, committed_at_ms) VALUES (?, ?, ?)",
      )
      .run(d.assessment, "a", 10_200);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toEqual(result);
  });

  it("rejects cross-operation and cross-session mismatches", () => {
    const db = setup();
    const d1 = seedDecision(db, { session: "sess-1", operation: "op-1", assessment: "assess-1" });
    const d2 = seedDecision(db, { session: "sess-2", operation: "op-2", assessment: "assess-2" });
    seedCutoff(db, d1.assessment, 1, null);
    seedCutoff(db, d2.assessment, 1, null);

    seedPacket(db, {
      session: d2.session,
      operation: d2.operation,
      seq: 1,
      receivedAtMs: d2.assessedAtMs - 100,
    });
    expect(readFrozenEvidence(db, d1.session, d1.operation, d1.assessment)).toBeNull();
    expect(readFrozenEvidence(db, d2.session, d2.operation, d2.assessment)).not.toBeNull();

    seedPacket(db, {
      session: d1.session,
      operation: d1.operation,
      seq: 1,
      receivedAtMs: d1.assessedAtMs - 100,
    });
    expect(readFrozenEvidence(db, d1.session, d1.operation, d1.assessment)).not.toBeNull();

    const sameSessionOtherOp = seedDecision(db, {
      session: d1.session,
      operation: "op-9",
      assessment: "assess-9",
    });
    seedCutoff(db, sameSessionOtherOp.assessment, 1, null);
    expect(
      readFrozenEvidence(db, sameSessionOtherOp.session, sameSessionOtherOp.operation, sameSessionOtherOp.assessment),
    ).toBeNull();

    expect(readFrozenEvidence(db, d2.session, d1.operation, d1.assessment)).toBeNull();
    expect(readFrozenEvidence(db, d1.session, d2.operation, d1.assessment)).toBeNull();
    expect(readFrozenEvidence(db, d1.session, d1.operation, d2.assessment)).toBeNull();

    const otherMeasurement = makeMeasurement("op-2");
    db
      .prepare("UPDATE study_measurements_v2 SET payload = ?, summary = ? WHERE operation_id = ?")
      .run(
        JSON.stringify(otherMeasurement),
        JSON.stringify(summarize(otherMeasurement)),
        d1.operation,
      );
    expect(readFrozenEvidence(db, d1.session, d1.operation, d1.assessment)).toBeNull();
  });

  it("rejects wrong sequence even at the same timestamp", () => {
    const db = setup();
    const d = seedDecision(db);
    seedCutoff(db, d.assessment, 2, null);
    seedPacket(db, {
      session: d.session,
      operation: d.operation,
      seq: 1,
      receivedAtMs: d.assessedAtMs,
    });
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    db
      .prepare("UPDATE study_measurement_cutoffs_v2 SET seq = 1 WHERE assessment_id = ?")
      .run(d.assessment);
    db.prepare("UPDATE study_measurements_v2 SET seq = 2 WHERE operation_id = ?").run(d.operation);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    db
      .prepare("UPDATE study_measurement_cutoffs_v2 SET seq = 2 WHERE assessment_id = ?")
      .run(d.assessment);
    const matched = readFrozenEvidence(db, d.session, d.operation, d.assessment);
    expect(matched?.boundary.seq).toBe(2);
  });

  it("keeps frozen cutoff and boundary stable across a later retry", () => {
    const db = setup();
    const d1 = seedDecision(db, {
      session: "sess-1",
      operation: "op-1",
      assessment: "assess-1",
      assessedAtMs: 10_000,
    });
    seedCutoff(db, d1.assessment, 1, null);
    seedPacket(db, { session: d1.session, operation: d1.operation, seq: 1, receivedAtMs: 9_800 });
    const first = readFrozenEvidence(db, d1.session, d1.operation, d1.assessment);
    expect(first).not.toBeNull();

    const later = seedDecision(db, {
      session: d1.session,
      operation: "op-2",
      assessment: "assess-2",
      assessedAtMs: 15_000,
    });
    seedCutoff(db, later.assessment, 2, null);
    seedPacket(db, { session: later.session, operation: later.operation, seq: 2, receivedAtMs: 14_900 });

    const second = readFrozenEvidence(db, d1.session, d1.operation, d1.assessment);
    expect(second).toEqual(first);
    expect(second?.boundary.seq).toBe(1);
    expect(second?.boundary.assessedAtMs).toBe(d1.assessedAtMs);
    expect(
      db.prepare("SELECT seq FROM study_measurement_cutoffs_v2 WHERE assessment_id = ?").get(d1.assessment),
    ).toMatchObject({ seq: 1 });
  });

  it("returns frozen loss for seq=0 and rejects missing loss", () => {
    const db = setup();
    const d = seedDecision(db);
    seedCutoff(db, d.assessment, 0, "missing");

    const frozen = readFrozenEvidence(db, d.session, d.operation, d.assessment);
    expect(frozen?.boundary).toEqual({
      studySessionId: d.session,
      operationId: d.operation,
      assessmentId: d.assessment,
      taskId: d.taskId,
      assessedAtMs: d.assessedAtMs,
      seq: 0,
      loss: "missing",
      featureVersion: "behavior-v2",
    });
    expect(frozen?.metrics ?? null).toBeNull();

    db.prepare("UPDATE study_measurement_cutoffs_v2 SET loss = NULL WHERE assessment_id = ?").run(d.assessment);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
  });

  it("retains frozen loss for seq=0 when a packet is late but not for seq>0", () => {
    const db = setup();
    const d = seedDecision(db);
    seedCutoff(db, d.assessment, 0, "missing");
    seedPacket(db, {
      session: d.session,
      operation: d.operation,
      seq: 1,
      receivedAtMs: d.assessedAtMs + 500,
    });

    const frozen = readFrozenEvidence(db, d.session, d.operation, d.assessment);
    expect(frozen?.boundary.seq).toBe(0);
    expect(frozen?.boundary.loss).toBe("missing");
    expect(frozen?.metrics ?? null).toBeNull();

    db
      .prepare("UPDATE study_measurement_cutoffs_v2 SET seq = 1, loss = NULL WHERE assessment_id = ?")
      .run(d.assessment);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
  });

  it("rejects tampered summary and invalid packets without throwing", () => {
    const db = setup();
    const d = seedDecision(db);
    seedCutoff(db, d.assessment, 1, null);
    const m = seedPacket(db, {
      session: d.session,
      operation: d.operation,
      seq: 1,
      receivedAtMs: d.assessedAtMs - 100,
    });
    const goodSummary = JSON.stringify(summarize(m));
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).not.toBeNull();

    const setSummary = (summary: string) =>
      db.prepare("UPDATE study_measurements_v2 SET summary = ? WHERE operation_id = ?").run(summary, d.operation);
    const setPayload = (payload: string) =>
      db.prepare("UPDATE study_measurements_v2 SET payload = ? WHERE operation_id = ?").run(payload, d.operation);

    setSummary(JSON.stringify({ ...summarize(m), moves: m.buckets.length + 999 }));
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
    setSummary("{broken");
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
    setSummary("{}");
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    setSummary(goodSummary);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).not.toBeNull();

    setPayload(JSON.stringify({ ...m, durationMs: -5 }));
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
    setPayload("{not-json");
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
  });

  it("returns null for missing cutoff, lost expected packet, bad seq, and loss mismatch", () => {
    const db = setup();
    const d = seedDecision(db);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    seedCutoff(db, d.assessment, 1, null);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    seedPacket(db, { session: d.session, operation: d.operation, seq: 1, receivedAtMs: d.assessedAtMs - 100 });
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).not.toBeNull();

    db.prepare("UPDATE study_measurement_cutoffs_v2 SET seq = -1 WHERE assessment_id = ?").run(d.assessment);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    db.prepare("UPDATE study_measurement_cutoffs_v2 SET seq = 1, loss = ? WHERE assessment_id = ?")
      .run("missing", d.assessment);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    db.prepare("UPDATE study_measurement_cutoffs_v2 SET loss = NULL WHERE assessment_id = ?").run(d.assessment);
    db.prepare("UPDATE study_measurements_v2 SET seq = 2 WHERE operation_id = ?").run(d.operation);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
  });

  it("rejects corrupt decision JSON, digest, binding, ID, and schema tampering", () => {
    const db = setup();
    const d = seedDecision(db);
    seedCutoff(db, d.assessment, 0, "missing");
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).not.toBeNull();

    const updateDecision = (json: string, hash?: string) =>
      db
        .prepare("UPDATE study_decisions_v1 SET decision_json = ?, decision_hash = ? WHERE assessment_id = ?")
        .run(json, hash ?? digest(json), d.assessment);
    const writeDecisionJson = (value: unknown) => updateDecision(JSON.stringify(value));

    db.prepare("UPDATE study_decisions_v1 SET decision_json = ? WHERE assessment_id = ?")
      .run("{corrupt", d.assessment);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    updateDecision(`${d.decisionJson} `, digest(d.decisionJson));
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    writeDecisionJson({ ...d.decision, schemaVersion: STUDY_SCHEMA_VERSION + 1 });
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
    writeDecisionJson({ ...d.decision, studySessionId: "sess-other" });
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
    writeDecisionJson({ ...d.decision, operationId: "op-other" });
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
    writeDecisionJson({ ...d.decision, assessmentId: "assess-other" });
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    writeDecisionJson(d.decision);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).not.toBeNull();

    db.prepare("UPDATE study_decisions_v1 SET task_id = ? WHERE assessment_id = ?").run("other_task", d.assessment);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
    db.prepare("UPDATE study_decisions_v1 SET task_id = ? WHERE assessment_id = ?").run(d.taskId, d.assessment);

    db.prepare("UPDATE study_decisions_v1 SET expires_at_ms = ? WHERE assessment_id = ?")
      .run(d.expiresAtMs + 1, d.assessment);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
    db.prepare("UPDATE study_decisions_v1 SET expires_at_ms = ? WHERE assessment_id = ?")
      .run(d.expiresAtMs, d.assessment);

    db.prepare("UPDATE study_decisions_v1 SET binding_hash = ? WHERE assessment_id = ?")
      .run(digest("tampered"), d.assessment);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
  });

  it("returns null after packet, cutoff, or cascading session deletion", () => {
    const db = setup();
    const d = seedDecision(db);
    seedCutoff(db, d.assessment, 1, null);
    seedPacket(db, { session: d.session, operation: d.operation, seq: 1, receivedAtMs: d.assessedAtMs - 100 });
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).not.toBeNull();

    db.prepare("DELETE FROM study_measurements_v2 WHERE operation_id = ?").run(d.operation);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    seedPacket(db, { session: d.session, operation: d.operation, seq: 1, receivedAtMs: d.assessedAtMs - 100 });
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).not.toBeNull();

    db.prepare("DELETE FROM study_measurement_cutoffs_v2 WHERE assessment_id = ?").run(d.assessment);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();

    seedCutoff(db, d.assessment, 1, null);
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).not.toBeNull();

    db.prepare("DELETE FROM study_sessions WHERE study_session_id = ?").run(d.session);
    expect(
      db.prepare("SELECT COUNT(*) AS n FROM study_decisions_v1 WHERE assessment_id = ?").get(d.assessment),
    ).toMatchObject({ n: 0 });
    expect(readFrozenEvidence(db, d.session, d.operation, d.assessment)).toBeNull();
  });
});
