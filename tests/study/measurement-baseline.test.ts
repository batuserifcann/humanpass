import { expect, it } from "vitest";
import { assess } from "@/lib/risk/score";
import { summarizeOperation } from "@/lib/study/server-features";
import { visit, policy } from "@/tests/fixtures/measurement-v1";

const epoch = 1_700_000_000_000;
const run = (operationId: string, cutoff: number, assessedAtMs: number) => {
  const evidence = summarizeOperation(visit, operationId, cutoff).evidence;
  const context = {
    studySessionId: visit.session.studySessionId,
    operationId,
    assessmentId: `${operationId}-${cutoff}`,
    assessedAtMs,
  };
  return { evidence, result: assess(context, evidence, policy) };
};

it("assesses frozen V1 features without future evidence", () => {
  const four = run("op-002", 4, epoch + 2700);
  const five = run("op-003", 5, epoch + 3600);
  const six = run("op-003", 6, epoch + 4000);
  expect(four.evidence.features).toEqual({
    durationMs: 750,
    requestCount: 2,
    duplicateCount: 0,
    failedCount: 0,
  });
  expect(four.evidence.evidenceWindow).toEqual({
    browserSeq: { first: 5, last: 9 },
    serverSeq: { first: 3, last: 4 },
  });
  expect(four.evidence.lastReceivedAtMs).toBe(epoch + 2600);
  expect(four.result).toMatchObject({
    state: "low_risk",
    reasonCodes: ["low_score"],
    policyVersion: "rehearsal-v1",
  });
  expect(four.result.automationScore).toBeCloseTo(0.15);
  expect(five.evidence.evidenceWindow).toEqual({
    browserSeq: null,
    serverSeq: { first: 5, last: 5 },
  });
  expect(five.evidence.features.durationMs).toBeNull();
  expect(five.evidence.lastReceivedAtMs).toBe(epoch + 3000);
  expect(five.result).toMatchObject({
    state: "insufficient_evidence",
    reasonCodes: ["missing_browser_evidence"],
    automationScore: null,
  });
  expect(six.evidence.features).toEqual({
    durationMs: 500,
    requestCount: 2,
    duplicateCount: 0,
    failedCount: 0,
  });
  expect(six.evidence.evidenceWindow).toEqual({
    browserSeq: { first: 10, last: 11 },
    serverSeq: { first: 5, last: 6 },
  });
  expect(six.evidence.lastReceivedAtMs).toBe(epoch + 3900);
  expect(six.result).toMatchObject({ state: "needs_verification", reasonCodes: ["ambiguous_score"] });
  expect(six.result.automationScore).toBeCloseTo(0.3);
});
