import { describe, expect, it } from "vitest";
import { inspectVisit, summarizeSlice } from "@/research/pilot-integrity";
import { session, batches, observations } from "../fixtures/study.synthetic";

const visit = { session, batches, observations };
describe("P07A / P08A · label-free integrity counters", () => {
  it("joins by receipt, never by the order of exported batches", () => {
    expect(inspectVisit({ ...visit, batches: [...batches].reverse() })).toMatchObject({
      validBatches: 3, receivedBatches: 3, completedTasks: 3, ordered: true, errors: [],
    });
  });

  it("counts a repeated delivery exactly once but detects a second accepted receipt", () => {
    const retry = { ...observations[5], serverSeq: 7 };
    expect(inspectVisit({ ...visit, observations: [...observations, { ...retry, outcome: "duplicate" }] }))
      .toMatchObject({ retries: 1, receivedBatches: 3, ordered: true });
    expect(inspectVisit({ ...visit, observations: [...observations, retry] }).errors).toContain("bad_receipt");
  });

  it("detects mixed sessions and independently checks both clocks", () => {
    const mixed = [{ ...batches[0], studySessionId: "other" }, batches[1], batches[2]];
    expect(inspectVisit({ ...visit, batches: mixed }).errors).toContain("wrong_session_or_operation");
    const crossed = [...observations.slice(0, 5), { ...observations[5], studySessionId: "other" }];
    expect(inspectVisit({ ...visit, observations: crossed })).toMatchObject({
      ordered: false, receivedBatches: 2, completedTasks: 2, expectedTasks: 3,
    });
    const shifted = [...observations.slice(0, 5), { ...observations[5], receivedAtMs: 1 }];
    expect(inspectVisit({ ...visit, observations: shifted }).errors).toContain("server_order");
    const old = { ...batches[2].events[0], elapsedMs: 1 };
    const outOfOrder = { ...batches[2], events: [old, batches[2].events[1]] } as const;
    expect(inspectVisit({ ...visit, batches: [batches[0], batches[1], outOfOrder] }).errors).toContain("browser_order");
  });

  it("keeps rejected batches and incomplete visits in the denominators", () => {
    const bad = { ...batches[0], events: [{ ...batches[0].events[0], text: "invalid" }] } as const;
    const slice = summarizeSlice([{ ...visit, batches: [bad, batches[1]] }]);
    expect(slice).toMatchObject({ validBatches: 1, batches: 2, orderedVisits: 0, completedTasks: 1, expectedTasks: 3 });
    expect(JSON.stringify(slice)).not.toContain(session.studySessionId);
    expect(summarizeSlice([])).toMatchObject({ visits: 0, expectedTasks: 0 });
    expect(() => summarizeSlice([visit, visit])).toThrow("INVALID_VISIT_MANIFEST");
  });
});
