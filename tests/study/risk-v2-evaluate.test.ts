import { describe, expect, it } from "vitest";
import { evaluateV2 } from "@/lib/risk/v2/evaluate";
import { buildEvidence } from "@/lib/risk/v2/evidence";
import type { PastTask } from "@/lib/risk/v2/history";
import type { StudyTaskId } from "@/lib/study/contracts";

function run(evidence: ReturnType<typeof buildEvidence>, order = 1, past: readonly PastTask[] = []) {
  if (!evidence) throw new Error("invalid evidence");
  return evaluateV2(evidence, order, past);
}

function baseEvidence(taskId: StudyTaskId) {
  return buildEvidence(
    { studySessionId: "s", assessmentId: "a", operationId: "o", taskId, seq: 1, loss: null, assessedAtMs: 1000, featureVersion: "behavior-v2" },
    { version: 2, operationId: "o", durationMs: 500, buckets: [], marks: [
      { kind: "cue", method: "unknown", at: 0 }, { kind: "key", method: "keyboard", at: 10 },
      { kind: "key", method: "keyboard", at: 20 }, { kind: "key", method: "keyboard", at: 30 },
    ] },
  );
}

function past(overrides: Partial<PastTask> = {}): PastTask {
  return { studySessionId: "s", operationId: "prior-op-77", taskId: "catalog_search", completedAtMs: 900, order: 1,
    outcome: "passed", wrongAttempts: 1, observed: false, ...overrides };
}

describe("evaluateV2", () => {
  it("scores the exact keyboard fixture high across task ids with expected actions", () => {
    for (const id of ["catalog_search", "synthetic_form", "sample_vote"] satisfies StudyTaskId[]) {
      const r = run(baseEvidence(id));
      expect(r.band).toBe("high");
      expect(r.recommendation).toBe(id === "catalog_search" ? "observe" : "verify");
    }
  });

  it("marks one touch press release activate with a cue insufficient", () => {
    const r = run(buildEvidence(
      { studySessionId: "s", assessmentId: "a", operationId: "o", taskId: "synthetic_form", seq: 1, loss: null, assessedAtMs: 1000, featureVersion: "behavior-v2" },
      { version: 2, operationId: "o", durationMs: 500, buckets: [], marks: [
        { kind: "cue", method: "unknown", at: 0 }, { kind: "press", method: "touch", at: 10 },
        { kind: "release", method: "touch", at: 20 }, { kind: "activate", method: "touch", at: 30 },
      ] },
    ));
    expect(r).toMatchObject({ state: "insufficient", score: null });
  });

  it("returns no score for seq 0 with network loss and null payload", () => {
    const r = run(buildEvidence(
      { studySessionId: "s", assessmentId: "a", operationId: "o", taskId: "synthetic_form", seq: 0, loss: "network", assessedAtMs: 1000, featureVersion: "behavior-v2" },
      null,
    ));
    expect(r).toMatchObject({ state: "insufficient", score: null, baseScore: null, reason: "boundary_loss", loss: "network" });
  });

  it("applies only eligible history, handles replay and hides ids and raw data", () => {
    const ev = baseEvidence("synthetic_form");
    const valid = past();
    const ignored = [past({ studySessionId: "foreign-session", operationId: "foreign-op" }),
      past({ completedAtMs: 1001, operationId: "future-op" }), past({ operationId: "o" })];
    const clean = run(ev, 2, ignored);
    expect(clean.history).toEqual({ count: 0, positive: 0, negative: 0, proposedDelta: 0, appliedDelta: 0 });
    expect(clean.score).toBe(run(ev, 2).score);
    const r = run(ev, 2, [valid, valid]);
    expect(r.history.count).toBe(1);
    expect(r.history.proposedDelta).toBeCloseTo(0.015, 10);
    expect(r.history.appliedDelta).toBe(0);
    expect(run(ev, 2, [valid, past({ wrongAttempts: 0 })]).history.count).toBe(0);
    expect(run(ev, 2, [valid])).toEqual(r);
    const text = JSON.stringify(r);
    expect(Object.keys(r).sort()).toEqual([
      "state", "score", "band", "baseScore", "baseBand", "history",
      "reason", "explanation", "recommendation", "policyVersion", "corroborated", "flagged",
      "contributions", "excluded", "loss",
    ].sort());
    expect(text).not.toMatch(/"(studySessionId|assessmentId|operationId|marks|method|buckets|durationMs)"\s*:/);
    expect(text).not.toContain("prior-op-77");
  });

  it("crosses from low to medium only after wrong-attempt pass history", () => {
    const ev = buildEvidence(
      { studySessionId: "s", assessmentId: "a", operationId: "o", taskId: "synthetic_form", seq: 1, loss: null, assessedAtMs: 1000, featureVersion: "behavior-v2" },
      { version: 2, operationId: "o", durationMs: 500, buckets: [], marks: [
        { kind: "cue", method: "unknown", at: 0 }, { kind: "key", method: "keyboard", at: 169 },
        { kind: "key", method: "keyboard", at: 224 }, { kind: "key", method: "keyboard", at: 279 },
      ] },
    );
    const before = run(ev, 2);
    const after = run(ev, 2, [past()]);
    expect(before.baseScore).toBeCloseTo(0.339, 2);
    expect(before.band).toBe("low");
    expect(after.baseBand).toBe("low");
    expect(after.history.proposedDelta).toBeCloseTo(0.015, 10);
    expect(after.history.appliedDelta).toBeCloseTo(0.015, 10);
    expect(after.band).toBe("medium");
  });
});
