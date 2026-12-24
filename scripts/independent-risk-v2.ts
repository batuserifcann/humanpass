import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { STUDY_TASKS } from "@/lib/study/contracts";
import { bindingHash, digest, payloadHash, type OperationBinding } from "@/lib/study/operation";
import { prepareDecisions, transaction } from "@/lib/server/research-operations";
import { completeProgress, nonVotePayloadHash, prepareProgress, startProgress, visitStopped } from "@/lib/server/risk-v2-progress";
import { answerV2Challenge, openV2Challenge, prepareV2Challenges } from "@/lib/server/risk-v2-challenge";
import { buildEvidence } from "@/lib/risk/v2/evidence";
import { evaluateV2 } from "@/lib/risk/v2/evaluate";
import type { PastTask } from "@/lib/risk/v2/history";
import { LAB_POLICY } from "@/lib/risk/v2/policy";
import { requireIndependent } from "@/research/risk-v2-gate";
import { sourceDigest } from "@/research/measurement-matrix";
import { makePacket, scenarios, solve } from "@/research/risk-v2-scenarios";

function wrongAnswer(question: unknown, correct: string[]): string[] {
  const q = (typeof question === "object" && question !== null ? question : {}) as Record<string, unknown>;
  const kind = q.kind ?? q.type;
  if (typeof kind === "string" && kind.includes("order")) return [...correct].reverse();
  const list: unknown[] = Array.isArray(q.options) ? q.options : [];
  const values = list.flatMap((option): string[] => {
    if (typeof option === "string") return [option];
    if (typeof option === "object" && option !== null) {
      const o = option as Record<string, unknown>;
      if (typeof o.value === "string") return [o.value];
      if (typeof o.id === "string") return [o.id];
    }
    return [];
  });
  const different = values.find((value) => !correct.includes(value));
  if (different === undefined) throw new Error("NO_WRONG_OPTION");
  return [different];
}

requireIndependent(JSON.parse(readFileSync(process.argv[2], "utf8")));
const source = sourceDigest();
const version = LAB_POLICY.version;
const id = randomUUID();
const dir = `data/independent/${id}`;
mkdirSync(dir, { recursive: true, mode: 0o700 });
writeFileSync(`${dir}/plan.json`, JSON.stringify({ source, version, scenarios }), { mode: 0o600, flag: "wx" });
const db = new DatabaseSync(`${dir}/study.sqlite`);
db.exec("PRAGMA foreign_keys=ON;");
db.exec(`CREATE TABLE study_sessions (
  study_session_id TEXT PRIMARY KEY, consent_active INTEGER, expires_at_ms INTEGER, ordinal INTEGER UNIQUE
)`);
prepareDecisions(db);
prepareProgress(db);
prepareV2Challenges(db);

for (const [ordinal, scenario] of scenarios.entries()) {
  const { profile } = scenario;
  const studySessionId = randomUUID();
  const sessionExpires = Date.now() + 3_600_000;
  db.prepare("INSERT INTO study_sessions (study_session_id, consent_active, expires_at_ms, ordinal) VALUES (?, 1, ?, ?)")
    .run(studySessionId, sessionExpires, ordinal);
  const past: PastTask[] = [];
  for (const [index, taskId] of STUDY_TASKS.entries()) {
    if (visitStopped(db, studySessionId)) break;
    const operationId = randomUUID();
    const assessmentId = randomUUID();
    const now = Date.now();
    const binding: OperationBinding = {
      studySessionId, operationId, assessmentId, taskId,
      payloadHash: taskId === "sample_vote" ? payloadHash("a") : nonVotePayloadHash(taskId),
      expiresAtMs: Math.min(sessionExpires, now + 120_000),
    };
    const boundary = {
      studySessionId, operationId, assessmentId, taskId, assessedAtMs: now,
      seq: index + 1, loss: null, featureVersion: "behavior-v2",
    } as const;
    const packet = makePacket(profile, operationId);
    const evidence = buildEvidence(boundary, packet);
    if (evidence === null) throw new Error("MISSING_EVIDENCE");
    const result = evaluateV2(evidence, index, past);
    const recommendation = result.recommendation;
    if (recommendation !== "pass" && recommendation !== "observe" && recommendation !== "verify") {
      throw new Error("INVALID_RECOMMENDATION");
    }
    const json = JSON.stringify({ boundary, packet, result });
    transaction(db, () => {
      db.prepare(`INSERT INTO study_decisions_v1
        (study_session_id, operation_id, assessment_id, task_id, payload_hash, binding_hash, expires_at_ms, decision_json, decision_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(studySessionId, operationId, assessmentId, taskId, binding.payloadHash,
          bindingHash(binding), binding.expiresAtMs, json, digest(json));
      startProgress(db, binding, recommendation, Date.now());
    });
    let grant: string | undefined;
    let wrongAttempts = 0;
    const answer = (value: string[]) =>
      transaction(db, () => answerV2Challenge(db, binding, value, Date.now()));
    if (recommendation === "verify") {
      const ctx = {
        taskId, method: evidence.methods[0] ?? "unknown",
        product: taskId === "catalog_search" ? "defter" : null, band: result.band,
      } as const;
      const view = transaction(db, () => openV2Challenge(db, binding, ctx, Date.now(), false,
        scenario.comparator ? "math" : undefined));
      const correct = solve(view.question);
      const wrong = wrongAnswer(view.question, correct);
      if (index === scenario.failAt) {
        let last: ReturnType<typeof answer> | undefined;
        for (let i = 0; i < 3; i++) { wrongAttempts++; last = answer(wrong); }
        if (last?.status !== "failed" || !visitStopped(db, studySessionId)) {
          throw new Error("FAIL_CLOSED_ASSERTION");
        }
        break;
      }
      if (index === scenario.retryAt) {
        const first = answer(wrong);
        wrongAttempts++;
        if (first.status !== "wrong") throw new Error("EXPECTED_WRONG");
      }
      const passed = answer(correct);
      if (passed.status !== "passed") throw new Error("EXPECTED_PASS");
      grant = passed.grant;
    } else if (db.prepare("SELECT 1 FROM study_challenges_v2 WHERE assessment_id = ?").get(assessmentId)) {
      throw new Error("UNEXPECTED_CHALLENGE");
    }
    const completedAtMs = Date.now();
    transaction(db, () => completeProgress(db, binding, completedAtMs, grant));
    past.push({
      studySessionId, operationId, taskId, completedAtMs, order: index,
      outcome: recommendation === "verify" ? "passed" : "none",
      wrongAttempts, observed: recommendation === "observe",
    });
  }
}
db.close();
console.log(id);
