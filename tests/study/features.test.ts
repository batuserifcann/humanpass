import { expect, it } from "vitest";
import { session, batches, observations } from "../fixtures/study.synthetic";
import { summarizeOperation } from "@/lib/study/server-features";

const visit = { session, batches, observations };
it("uses only accepted batches inside the frozen receipt window", () => {
  const before = summarizeOperation(visit, "op-003", 5);
  expect(before.evidence.evidenceWindow.browserSeq).toBeNull();
  expect(before.browser.durationMs).toBeNull();
  expect(before.server.meanGapMs).toBeNull();
  expect(summarizeOperation(visit, "op-003", 6).browser.durationMs).toBe(500);
});
it("distinguishes absent pointer from zero, retains keyboard timing without labels", () => {
  const result = summarizeOperation(visit, "op-002", 4);
  expect(result.browser).toMatchObject({
    meanKeyIntervalMs: 45,
    pointerDistance: null,
    missingPointer: true,
  });
  expect(result.server.meanGapMs).toBe(800);
  expect(result.evidence.features).toEqual({
    durationMs: 750,
    requestCount: 2,
    duplicateCount: 0,
    failedCount: 0,
  });
});

it("does not use a future task's invalid timing to change a prior decision", () => {
  const corrupt = {
    ...visit,
    observations: [...observations.slice(0, 5), { ...observations[5], receivedAtMs: 0 }],
  };
  expect(summarizeOperation(corrupt, "op-001", 2)).toEqual(summarizeOperation(visit, "op-001", 2));
  expect(summarizeOperation(corrupt, "op-003", 6).evidence.integrity).toBe("invalid");
});
