import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { LAB_POLICY } from "@/lib/risk/v2/policy";
import { evaluateV2 } from "@/lib/risk/v2/evaluate";
import { buildEvidence } from "@/lib/risk/v2/evidence";
import type { PastTask } from "@/lib/risk/v2/history";
import { chooseKind, type ChallengeContext } from "@/lib/risk/v2/challenges";
import { bindingHash, digest, payloadHash, type OperationBinding } from "@/lib/study/operation";
import { STUDY_TASKS, type StudyTaskId } from "@/lib/study/contracts";
import { nonVotePayloadHash } from "@/lib/server/risk-v2-progress";
import { scenarios, makePacket } from "@/research/risk-v2-scenarios";
import { sourceDigest } from "@/research/measurement-matrix";

type Rec = Record<string, unknown>;
type GroupName = "natural" | "mathComparison" | "terminal";
const s = (v: unknown): string => { assert.equal(typeof v, "string"); return v as string; };
const n = (v: unknown): number => { assert(Number.isSafeInteger(v)); return v as number; };
const newTotals = () => ({ expected: 0, started: 0, matched: 0, completed: 0, failed: 0, notRun: 0, grants: 0, votes: 0 });
const newMethod = () => ({ attempts: 0, success: 0, failure: 0, wrongAnswers: 0, durationMs: 0 });

function run(): void {
  const id = process.argv[2];
  assert(typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));
  const dir = join("data", "independent", id);
  const plan = JSON.parse(readFileSync(join(dir, "plan.json"), "utf8")) as Rec;
  assert.equal(plan.source, sourceDigest()); assert.equal(plan.version, LAB_POLICY.version);
  assert.deepStrictEqual(plan.scenarios, scenarios);
  const db = new DatabaseSync(join(dir, "study.sqlite"), { readOnly: true });
  try {
    const sessions = db.prepare("SELECT study_session_id, consent_active, expires_at_ms, ordinal FROM study_sessions ORDER BY ordinal").all() as unknown as Rec[];
    assert.equal(sessions.length, 33); assert.equal(scenarios.length, 33);
    const votes = db.prepare("SELECT assessment_id, option_id, committed_at_ms FROM study_vote_commits_v1").all() as unknown as Rec[];
    const vMap = new Map(votes.map((v) => [s(v.assessment_id), v]));
    assert.equal(vMap.size, votes.length);
    const totals = newTotals();
    const groups = { natural: { ...newTotals(), sessions: 0 }, mathComparison: { ...newTotals(), sessions: 0 }, terminal: { ...newTotals(), sessions: 0 } };
    const gProfiles: Record<GroupName, Set<string>> = { natural: new Set(), mathComparison: new Set(), terminal: new Set() };
    const perTask: Record<string, ReturnType<typeof newTotals>> = Object.fromEntries(STUDY_TASKS.map((t) => [t, newTotals()]));
    const perMethod: Record<string, ReturnType<typeof newMethod>> = {};
    const methodsByGroup: Record<GroupName, Record<string, ReturnType<typeof newMethod>>> = { natural: {}, mathComparison: {}, terminal: {} };
    const usedVotes = new Set<string>();
    for (let si = 0; si < sessions.length; si++) {
      const sess = sessions[si]; assert(sess); const sc = scenarios[si]; assert(sc);
      assert.equal(n(sess.ordinal), si); assert.equal(n(sess.consent_active), 1);
      const sessionExp = n(sess.expires_at_ms); const sessionId = s(sess.study_session_id);
      const gName: GroupName = sc.failAt !== null ? "terminal" : sc.comparator ? "mathComparison" : "natural";
      const group = groups[gName];
      group.sessions++; gProfiles[gName].add(sc.profile);
      for (const task of STUDY_TASKS) { totals.expected++; group.expected++; const pt = perTask[task]; assert(pt); pt.expected++; }
      const rows = db.prepare("SELECT study_session_id, operation_id, assessment_id, task_id, payload_hash, binding_hash, expires_at_ms, decision_json, decision_hash FROM study_decisions_v1 WHERE study_session_id = ? ORDER BY rowid").all(sessionId) as unknown as Rec[];
      const expectedRows = sc.failAt === null ? STUDY_TASKS.length : sc.failAt + 1;
      assert.equal(rows.length, expectedRows);
      totals.notRun += STUDY_TASKS.length - rows.length; group.notRun += STUDY_TASKS.length - rows.length;
      const pRows = db.prepare("SELECT assessment_id, study_session_id, task_id, binding_hash, recommendation, state, grant_hash, finished_at_ms, completed_at_ms FROM study_progress_v2 WHERE study_session_id = ?").all(sessionId) as unknown as Rec[];
      assert.equal(pRows.length, rows.length);
      const pMap = new Map(pRows.map((p) => [s(p.assessment_id), p]));
      const cRows = db.prepare("SELECT c.* FROM study_challenges_v2 c JOIN study_decisions_v1 d ON d.assessment_id = c.assessment_id WHERE d.study_session_id = ?").all(sessionId) as unknown as Rec[];
      const cMap = new Map(cRows.map((c) => [s(c.assessment_id), c]));
      assert.equal(cMap.size, cRows.length);
      const past: PastTask[] = []; let verifyCount = 0;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]; assert(r);
        const taskId = s(r.task_id); assert.equal(taskId, STUDY_TASKS[i]); assert.equal(s(r.study_session_id), sessionId);
        const payload = taskId === "sample_vote" ? payloadHash("a") : nonVotePayloadHash(taskId as "catalog_search" | "synthetic_form");
        assert.equal(s(r.payload_hash), payload);
        const op = { studySessionId: sessionId, operationId: s(r.operation_id), assessmentId: s(r.assessment_id), taskId: taskId as StudyTaskId, payloadHash: payload, expiresAtMs: n(r.expires_at_ms) };
        assert.equal(s(r.binding_hash), bindingHash(op as OperationBinding));
        const raw = s(r.decision_json); assert.equal(s(r.decision_hash), digest(raw));
        const saved = JSON.parse(raw) as { boundary: Rec; packet: unknown; result: unknown };
        assert(saved.boundary && typeof saved.boundary === "object");
        assert.equal(saved.boundary.studySessionId, sessionId); assert.equal(saved.boundary.operationId, op.operationId); assert.equal(saved.boundary.assessmentId, op.assessmentId); assert.equal(saved.boundary.taskId, taskId);
        const assessedAtMs = n(saved.boundary.assessedAtMs); assert(assessedAtMs < sessionExp); assert.equal(saved.boundary.seq, i + 1);
        const packet = makePacket(sc.profile, op.operationId);
        assert.deepStrictEqual(saved.packet, packet);
        const evidence = buildEvidence(saved.boundary, packet); assert(evidence);
        const replay = evaluateV2(evidence, i, past);
        assert.deepStrictEqual(saved.result, replay);
        const p = pMap.get(op.assessmentId); assert(p);
        assert.equal(s(p.study_session_id), sessionId); assert.equal(s(p.task_id), taskId); assert.equal(s(p.binding_hash), s(r.binding_hash));
        assert.equal(s(p.recommendation), replay.recommendation); assert.equal(p.grant_hash, null);
        const completed = s(p.state) === "completed"; const failed = s(p.state) === "failed";
        assert(completed || failed);
        if (sc.failAt !== null) assert.equal(failed, i === sc.failAt); else assert(completed);
        const verify = replay.recommendation === "verify"; const ch = cMap.get(op.assessmentId);
        let failures = 0;
        if (!verify) assert.equal(ch, undefined); else {
          assert(ch); verifyCount++;
          assert.equal(s(ch.binding_hash), s(r.binding_hash));
          assert.equal(ch.version, LAB_POLICY.version);
          const ctx = { taskId: taskId as StudyTaskId, band: replay.band, method: evidence.methods[0] ?? "unknown", product: taskId === "catalog_search" ? "defter" : null } as unknown as ChallengeContext;
          const kind = s(ch.kind); assert.equal(kind, sc.comparator ? "math" : chooseKind(ctx));
          failures = n(ch.failures); assert.equal(failures, failed ? 3 : sc.retryAt === i ? 1 : 0);
          assert.equal(s(ch.state), failed ? "failed" : "passed");
          const startedAt = n(ch.started_at_ms); const finishedAt = n(p.finished_at_ms);
          assert(startedAt >= assessedAtMs && finishedAt >= startedAt && finishedAt < n(ch.deadline_at_ms));
          const gm = (methodsByGroup[gName][kind] ??= newMethod());
          for (const m of [perMethod[kind] ??= newMethod(), gm]) { m.attempts++; m.durationMs += n(p.finished_at_ms) - startedAt; if (completed) m.success++; else m.failure++; m.wrongAnswers += failures; }
        }
        if (completed) { const doneAt = n(p.completed_at_ms); assert(doneAt < op.expiresAtMs); if (verify) assert(n(p.finished_at_ms) < sessionExp); else assert.equal(p.finished_at_ms, null); }
        if (failed) { assert.equal(p.completed_at_ms, null); assert(n(p.finished_at_ms) < sessionExp); }
        const v = vMap.get(op.assessmentId);
        if (taskId === "sample_vote" && completed) { assert(v); assert.equal(s(v.option_id), "a"); assert.equal(n(v.committed_at_ms), n(p.completed_at_ms)); usedVotes.add(op.assessmentId); } else assert.equal(v, undefined);
        const pt = perTask[taskId]; assert(pt);
        for (const c of [totals, group, pt]) { c.started++; c.matched++; if (completed) c.completed++; else c.failed++; if (verify && completed) c.grants++; if (taskId === "sample_vote" && completed) c.votes++; }
        if (completed) past.push({ studySessionId: sessionId, operationId: op.operationId, taskId: taskId as StudyTaskId, completedAtMs: n(p.completed_at_ms), order: i, outcome: verify ? "passed" : "none", wrongAttempts: failures, observed: s(p.recommendation) === "observe" });
      }
      assert.equal(verifyCount, cRows.length);
    }
    assert.equal(usedVotes.size, votes.length);
    for (const pt of Object.values(perTask)) pt.notRun = pt.expected - pt.started;
    assert.equal(totals.started, totals.completed + totals.failed); assert.equal(totals.expected, totals.started + totals.notRun);
    const across = new Set([...gProfiles.natural, ...gProfiles.mathComparison, ...gProfiles.terminal]);
    const six = new Set(scenarios.map((x) => x.profile));
    assert.equal(six.size, 6); assert.equal(across.size, 6);
    for (const p of six) assert(across.has(p));
    for (const g of ["natural", "mathComparison", "terminal"] as const) assert(groups[g].sessions > 0);
    for (const k of ["context", "logic", "order", "interaction", "accessible", "math"]) assert((perMethod[k]?.attempts ?? 0) > 0);
    process.stdout.write(JSON.stringify({ source: sourceDigest(), version: LAB_POLICY.version, totals, perTask, perMethod, methodsByGroup, groups }) + "\n");
  } finally {
    db.close();
  }
}

try { run(); } catch { process.stderr.write("audit failed\n"); process.exitCode = 1; }
