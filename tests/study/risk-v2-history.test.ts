import { describe, expect, it } from "vitest";
import { applyHistory, historyEffect, type PastTask } from "@/lib/risk/v2/history";

type CurrentInput = Parameters<typeof historyEffect>[0];

const CURRENT: CurrentInput = {
  studySessionId: "session-1",
  operationId: "op-current",
  taskId: "sample_vote",
  assessedAtMs: 1000,
  order: 10,
};

function past(overrides: Partial<PastTask> = {}): PastTask {
  return {
    studySessionId: "session-1",
    operationId: "op-1",
    taskId: "catalog_search",
    completedAtMs: 500,
    order: 1,
    outcome: "passed",
    wrongAttempts: 0,
    observed: false,
    ...overrides,
  };
}

function current(overrides: Partial<CurrentInput> = {}): CurrentInput {
  return { ...CURRENT, ...overrides };
}

const EMPTY = { count: 0, delta: 0, positive: 0, negative: 0 };

describe("historyEffect", () => {
  it("has no effect for the first catalog task", () => {
    const records = [
      past({ taskId: "catalog_search", order: 1, operationId: "op-a" }),
      past({ taskId: "synthetic_form", order: 2, operationId: "op-b" }),
    ];
    expect(historyEffect(current({ taskId: "catalog_search", order: 10 }), records, 0.05)).toEqual(EMPTY);
  });

  it("only counts tasks strictly earlier in the catalog", () => {
    const records = [
      past({ taskId: "catalog_search", order: 1, operationId: "op-a" }),
      past({ taskId: "synthetic_form", order: 2, operationId: "op-b" }),
      past({ taskId: "sample_vote", order: 3, operationId: "op-c" }),
    ];
    const res = historyEffect(current({ taskId: "synthetic_form" }), records, 0.05);
    expect(res.count).toBe(1);
    expect(res.delta).toBeLessThan(0);
  });

  it("allows equal timestamps only with strictly earlier order", () => {
    expect(historyEffect(CURRENT, [past({ completedAtMs: 1000, order: 9 })], 0.05).count).toBe(1);
    expect(historyEffect(CURRENT, [past({ completedAtMs: 1000, order: 10 })], 0.05)).toEqual(EMPTY);
    expect(historyEffect(CURRENT, [past({ completedAtMs: 999, order: 10 })], 0.05)).toEqual(EMPTY);
    expect(historyEffect(CURRENT, [past({ completedAtMs: 999, order: 11 })], 0.05)).toEqual(EMPTY);
  });

  it("ignores late, future, and malformed timestamps, orders, or attempts", () => {
    const malformed: PastTask[] = [
      past({ completedAtMs: 1001, order: 1 }),
      past({ completedAtMs: -1 }),
      past({ completedAtMs: Number.NaN }),
      past({ completedAtMs: Number.POSITIVE_INFINITY }),
      past({ completedAtMs: Number.MAX_SAFE_INTEGER + 1 }),
      past({ order: -1 }),
      past({ order: 1.5 }),
      past({ wrongAttempts: -1 }),
      past({ wrongAttempts: Number.NaN }),
      past({ wrongAttempts: 1.5 }),
    ];
    for (const record of malformed) {
      expect(historyEffect(CURRENT, [record], 0.05)).toEqual(EMPTY);
    }
    expect(historyEffect(current({ assessedAtMs: Number.NaN }), [past()], 0.05)).toEqual(EMPTY);
    expect(historyEffect(current({ assessedAtMs: -10 }), [past()], 0.05)).toEqual(EMPTY);
    expect(historyEffect(current({ order: -1 }), [past()], 0.05)).toEqual(EMPTY);
  });

  it("ignores foreign sessions and current operation or task", () => {
    expect(historyEffect(CURRENT, [past({ studySessionId: "session-2" })], 0.05)).toEqual(EMPTY);
    expect(historyEffect(CURRENT, [past({ operationId: CURRENT.operationId })], 0.05)).toEqual(EMPTY);
    expect(historyEffect(CURRENT, [past({ taskId: "sample_vote" })], 0.05)).toEqual(EMPTY);

    const local = past({ operationId: "op-local" });
    const foreignTwin = past({
      operationId: "op-local",
      studySessionId: "session-2",
      outcome: "failed",
    });
    expect(historyEffect(CURRENT, [foreignTwin, local], 0.05)).toEqual(
      historyEffect(CURRENT, [local], 0.05),
    );
  });

  it("never double counts exact duplicates", () => {
    const record = past({ wrongAttempts: 2 });
    const single = historyEffect(CURRENT, [record], 0.05);
    const repeated = historyEffect(CURRENT, [record, { ...record }, record], 0.05);
    expect(single.count).toBe(1);
    expect(repeated).toEqual(single);
  });

  it("is independent of input order", () => {
    const a = past({ operationId: "op-a", taskId: "catalog_search", order: 1 });
    const b = past({
      operationId: "op-b",
      taskId: "synthetic_form",
      order: 2,
      wrongAttempts: 2,
      observed: true,
    });
    const c = past({ operationId: "op-c", taskId: "catalog_search", order: 3, outcome: "none" });
    const expected = historyEffect(CURRENT, [a, b, c], 0.05);
    expect(historyEffect(CURRENT, [c, b, a], 0.05)).toEqual(expected);
    expect(historyEffect(CURRENT, [b, a, c], 0.05)).toEqual(expected);
    expect(historyEffect(CURRENT, [a, c, b], 0.05)).toEqual(expected);
    expect(expected.count).toBe(1);
  });

  it("ignores conflicting duplicates conservatively in any order", () => {
    const base = past({ operationId: "op-dup" });
    const variants: PastTask[] = [
      past({ operationId: "op-dup", outcome: "failed" }),
      past({ operationId: "op-dup", outcome: "none" }),
      past({ operationId: "op-dup", wrongAttempts: 1 }),
      past({ operationId: "op-dup", completedAtMs: 600 }),
      past({ operationId: "op-dup", order: 2 }),
      past({ operationId: "op-dup", observed: true }),
      past({ operationId: "op-dup", taskId: "synthetic_form" }),
    ];
    for (const other of variants) {
      const forward = historyEffect(CURRENT, [base, other], 0.05);
      const reverse = historyEffect(CURRENT, [other, base], 0.05);
      expect(forward).toEqual(EMPTY);
      expect(reverse).toEqual(EMPTY);
      expect(historyEffect(CURRENT, [base, other, base], 0.05)).toEqual(EMPTY);
    }
  });

  it("keeps valid records unchanged by same operation conflicts after cutoff", () => {
    const base = past({ operationId: "op-dup" });
    const afterCutoff: PastTask[] = [
      past({ operationId: "op-dup", outcome: "failed", completedAtMs: 1001 }),
      past({ operationId: "op-dup", outcome: "failed", order: 10 }),
      past({ operationId: "op-dup", wrongAttempts: 3, completedAtMs: 1001, order: 12 }),
    ];
    const single = historyEffect(CURRENT, [base], 0.05);
    expect(single.count).toBe(1);
    for (const other of afterCutoff) {
      expect(historyEffect(CURRENT, [base, other], 0.05)).toEqual(single);
      expect(historyEffect(CURRENT, [other, base], 0.05)).toEqual(single);
    }
  });

  it("gives no case from cancellation, expiry, technical, or failed outcomes", () => {
    const ignored: readonly PastTask["outcome"][] = [
      "cancelled",
      "expired",
      "technical",
      "failed",
    ];
    for (const outcome of ignored) {
      for (const observed of [false, true]) {
        const res = historyEffect(CURRENT, [past({ outcome, observed, wrongAttempts: 3 })], 0.05);
        expect(res).toEqual(EMPTY);
      }
    }
  });

  it("keeps neutral outcomes and empty records neutral", () => {
    expect(historyEffect(CURRENT, [], 0.05)).toEqual(EMPTY);
    const neutral = historyEffect(CURRENT, [past({ outcome: "none" })], 0.05);
    expect(neutral.delta).toBe(0);
    expect(neutral.positive).toBe(0);
    expect(neutral.negative).toBe(0);
  });

  it("gives small positive delta for passes after wrong attempts and bounded positive for observed", () => {
    const afterWrong = historyEffect(CURRENT, [past({ wrongAttempts: 2 })], 0.05);
    expect(afterWrong.count).toBe(1);
    expect(afterWrong.delta).toBeGreaterThan(0);
    expect(afterWrong.positive).toBeGreaterThan(0);
    expect(afterWrong.negative).toBe(0);

    const unobserved = historyEffect(CURRENT, [past({ wrongAttempts: 0, observed: false })], 0.05);
    const observed = historyEffect(CURRENT, [past({ wrongAttempts: 0, observed: true })], 0.05);
    expect(observed.delta).toBeGreaterThan(unobserved.delta);
    expect(observed.positive).toBeGreaterThan(unobserved.positive);

    const observedNone = historyEffect(CURRENT, [past({ outcome: "none", observed: true })], 0.05);
    expect(observedNone.delta).toBeGreaterThan(0);
    expect(observedNone.delta).toBeLessThanOrEqual(0.05);
  });

  it("gives limited negative delta for first-try passes", () => {
    const firstTry = historyEffect(CURRENT, [past({ wrongAttempts: 0, observed: false })], 0.05);
    expect(firstTry.count).toBe(1);
    expect(firstTry.delta).toBeLessThan(0);
    expect(firstTry.negative).toBeGreaterThan(0);
    expect(firstTry.positive).toBe(0);
    expect(Math.abs(firstTry.delta)).toBeLessThanOrEqual(0.05);

    const withObserved = historyEffect(CURRENT, [past({ wrongAttempts: 0, observed: true })], 0.05);
    expect(withObserved.delta).toBeLessThan(0);
  });

  it("caps total effect within cap and 0..0.1", () => {
    const records = [
      past({ operationId: "op-a", wrongAttempts: 3, observed: true }),
      past({
        operationId: "op-b",
        taskId: "synthetic_form",
        order: 2,
        wrongAttempts: 1,
        observed: true,
      }),
    ];
    for (const cap of [0, 0.004, 0.02, 0.05, 0.1, 0.5, Number.NaN, -1]) {
      const bound = Number.isFinite(cap) ? Math.min(0.1, Math.max(0, cap)) : 0;
      const pos = historyEffect(CURRENT, records, cap);
      const neg = historyEffect(CURRENT, [past(), past({ operationId: "op-2", taskId: "synthetic_form", order: 2 })], cap);
      expect(pos.delta).toBe(pos.positive - pos.negative);
      expect(pos.positive).toBeLessThanOrEqual(bound);
      expect(pos.negative).toBeLessThanOrEqual(bound);
      expect(Math.abs(pos.delta)).toBeLessThanOrEqual(bound);
      expect(Math.abs(neg.delta)).toBeLessThanOrEqual(bound);
    }

    const zeroCap = historyEffect(CURRENT, records, 0);
    expect(zeroCap.delta).toBe(0);
    expect(zeroCap.positive).toBe(0);
    expect(zeroCap.negative).toBe(0);
  });
});

describe("applyHistory", () => {
  it("keeps null score null", () => {
    expect(applyHistory(null, 0.05, 0.35, 0.7)).toBeNull();
    expect(applyHistory(null, -0.05, 0.35, 0.7)).toBeNull();
  });

  it("never reclassifies high scores down through highAt", () => {
    expect(applyHistory(0.8, -0.5, 0.35, 0.7)).toBeGreaterThanOrEqual(0.7);
    expect(applyHistory(0.7, -0.7, 0.35, 0.7)).toBe(0.7);
    expect(applyHistory(0.75, -0.03, 0.35, 0.7)).toBeCloseTo(0.72, 10);
  });

  it("never reclassifies medium scores down through lowBelow", () => {
    expect(applyHistory(0.5, -0.5, 0.35, 0.7)).toBe(0.35);
    expect(applyHistory(0.35, -0.1, 0.35, 0.7)).toBe(0.35);
    expect(applyHistory(0.5, -0.05, 0.35, 0.7)).toBeCloseTo(0.45, 10);
  });

  it("clamps to [0, 1] and allows upward movement", () => {
    expect(applyHistory(0.2, -0.5, 0.35, 0.7)).toBe(0);
    expect(applyHistory(0.2, 0.05, 0.35, 0.7)).toBeCloseTo(0.25, 10);
    expect(applyHistory(0.5, 0.4, 0.35, 0.7)).toBeCloseTo(0.9, 10);
    expect(applyHistory(0.9, 0.5, 0.35, 0.7)).toBe(1);
    expect(applyHistory(1.5, 0.5, 0.35, 0.7)).toBe(1);
    expect(applyHistory(0.5, Number.NaN, 0.35, 0.7)).toBe(0.5);
  });

  it("protects mandatory bands when combined with history deltas", () => {
    const delta = historyEffect(CURRENT, [past({ wrongAttempts: 0 })], 0.05).delta * 20;
    const high = applyHistory(0.72, delta, 0.35, 0.7);
    const medium = applyHistory(0.4, delta, 0.35, 0.7);
    expect(high).toBeGreaterThanOrEqual(0.7);
    expect(medium).toBeGreaterThanOrEqual(0.35);
  });
});
