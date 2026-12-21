import { randomInt } from "node:crypto";
import { hasKeys } from "@/lib/study/fields";
import { digest, payloadHash, bindingHash } from "@/lib/study/operation";
import { checkOrigin, cookieHash, id, readBody, reply } from "./research-http";
import { activeOperation, findDecision, readDecision, StudyError } from "./research-operations";
import { handleStudy, secret, withStudy } from "./study-store";
import type { DatabaseSync } from "node:sqlite";

export function prepareChallenges(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS study_challenges (
    assessment_id TEXT PRIMARY KEY REFERENCES study_decisions_v1(assessment_id) ON DELETE CASCADE,
    nonce_hash TEXT NOT NULL, answer_hash TEXT NOT NULL, started INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0, finished INTEGER, outcome TEXT
  ) STRICT;
  CREATE TABLE IF NOT EXISTS study_grants (
    grant_hash TEXT PRIMARY KEY, binding_hash TEXT NOT NULL,
    expires_at_ms INTEGER NOT NULL, consumed_at_ms INTEGER,
    assessment_id TEXT UNIQUE REFERENCES study_decisions_v1(assessment_id) ON DELETE CASCADE
  ) STRICT;`);
}

export function stepUp(request: Request, mode: "start" | "verify" | "cancel") {
  return handleStudy(async () => {
    checkOrigin(request);
    const hash = cookieHash(request);
    const body = await readBody(request);
    const fields = ["operationId", "assessmentId", "optionId"];
    if (mode !== "start") fields.push("nonce");
    if (mode === "verify") fields.push("answer");
    const { operationId, assessmentId, optionId, nonce, answer } = body;
    if (
      !hasKeys(body, fields) ||
      !id(operationId) ||
      !id(assessmentId) ||
      (optionId !== "a" && optionId !== "b") ||
      (mode !== "start" && !id(nonce)) ||
      (mode === "verify" && (typeof answer !== "string" || !/^\d{1,3}$/.test(answer)))
    )
      throw new StudyError(400, "INVALID_REQUEST");
    return withStudy(false, (db) => {
      const now = Date.now();
      const { taskId, studySessionId } = activeOperation(db, hash, operationId, now);
      const row = findDecision(db, studySessionId, operationId);
      if (!row || taskId !== "sample_vote") throw new StudyError(403, "NO_DECISION");
      const expiresAtMs = Number(row.expires_at_ms);
      const binding = {
        operationId,
        assessmentId,
        taskId,
        studySessionId,
        payloadHash: payloadHash(optionId),
        expiresAtMs,
      };
      if (readDecision(row, binding, now).state === "low_risk") throw new StudyError(409, "NOT_REQUIRED");
      prepareChallenges(db);
      const prior = db.prepare("SELECT * FROM study_challenges WHERE assessment_id=?").get(assessmentId);
      if (mode === "start") {
        if (prior) throw new StudyError(409, "ALREADY_STARTED");
        const token = secret(),
          left = randomInt(2, 10),
          right = randomInt(2, 10);
        db.prepare(
          "INSERT INTO study_challenges(assessment_id,nonce_hash,answer_hash,started) VALUES(?,?,?,?)"
        ).run(assessmentId, digest(token), digest(token + ":" + (left + right)), now);
        return reply({ nonce: token, left, right, expiresAtMs });
      }
      if (!prior || prior.finished !== null || prior.nonce_hash !== digest(String(nonce)))
        throw new StudyError(403, "INVALID_CHALLENGE");
      const correct = mode === "verify" && prior.answer_hash === digest(nonce + ":" + answer);
      const attempts = Number(prior.attempts) + Number(mode === "verify");
      const status = mode === "cancel" ? "cancelled" : correct ? "passed" : attempts >= 3 ? "failed" : null;
      db.prepare("UPDATE study_challenges SET attempts=?,finished=?,outcome=? WHERE assessment_id=?").run(
        attempts,
        status ? now : null,
        status,
        assessmentId
      );
      if (mode === "cancel") return reply({ cancelled: true });
      if (!correct) return reply({ error: "WRONG_ANSWER", remaining: 3 - attempts }, 422);
      const grant = secret();
      db.prepare("INSERT INTO study_grants VALUES(?,?,?,NULL,?)").run(
        digest(grant),
        bindingHash(binding),
        expiresAtMs,
        assessmentId
      );
      return reply({ grant, expiresAtMs });
    });
  });
}
