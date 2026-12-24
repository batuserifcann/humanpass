import { describe, expect, it } from "vitest";
import { LAB_POLICY, parsePolicy, ruleValue } from "@/lib/risk/v2/policy";
import type { Policy, Rule } from "@/lib/risk/v2/policy";
import { GROUPS } from "@/lib/risk/v2/quality";

function rule(low: number, high: number, direction: Rule["direction"]): Rule {
  return { weight: 1, low, high, direction };
}

function rawPolicy() {
  return {
    version: "lab-v2-1",
    lowBelow: 0.35,
    highAt: 0.7,
    flagAt: 0.5,
    historyCap: 0.05,
    rules: {
      movement: rule(3, 8, "above"),
      contact: rule(15, 70, "below"),
      keyboard: rule(25, 100, "below"),
      scroll: rule(4, 12, "above"),
      timing: rule(40, 180, "below"),
      sequence: rule(15, 100, "below"),
    },
  };
}

function mustParse(raw: unknown): Policy {
  const policy = parsePolicy(raw);
  if (policy === null) throw new Error("Expected a valid policy");
  return policy;
}

describe("policy", () => {
  it("exports frozen synthetic experimental defaults", () => {
    expect(LAB_POLICY.version).toBe("lab-v2-1");
    expect([
      LAB_POLICY.lowBelow,
      LAB_POLICY.highAt,
      LAB_POLICY.flagAt,
      LAB_POLICY.historyCap,
    ]).toEqual([0.35, 0.7, 0.5, 0.05]);
    expect(LAB_POLICY.rules).toEqual({
      movement: { weight: 1, low: 3, high: 8, direction: "above" },
      contact: { weight: 1, low: 15, high: 70, direction: "below" },
      keyboard: { weight: 1, low: 25, high: 100, direction: "below" },
      scroll: { weight: 1, low: 4, high: 12, direction: "above" },
      timing: { weight: 1, low: 40, high: 180, direction: "below" },
      sequence: { weight: 1, low: 15, high: 100, direction: "below" },
    });
    expect(Object.isFrozen(LAB_POLICY)).toBe(true);
    expect(Object.isFrozen(LAB_POLICY.rules)).toBe(true);
    for (const group of GROUPS) {
      const item = LAB_POLICY.rules[group];
      expect(item).not.toBeNull();
      if (item !== null) expect(Object.isFrozen(item)).toBe(true);
    }
  });

  it("enforces numeric and strict ordering boundaries", () => {
    const base = rawPolicy();
    for (const patch of [
      { lowBelow: Number.MIN_VALUE },
      { lowBelow: 0.2, highAt: 0.200001 },
      { flagAt: 1 },
      { historyCap: 0 },
      { historyCap: 0.1 },
    ]) {
      expect(parsePolicy({ ...base, ...patch })).not.toBeNull();
    }

    for (const patch of [
      { lowBelow: 0 },
      { lowBelow: -0.01 },
      { lowBelow: 1 },
      { highAt: 0 },
      { highAt: 1 },
      { lowBelow: 0.35, highAt: 0.35 },
      { lowBelow: 0.8, highAt: 0.7 },
      { flagAt: 0 },
      { flagAt: -0.01 },
      { flagAt: 1.01 },
      { historyCap: -0.01 },
      { historyCap: 0.11 },
    ]) {
      expect(parsePolicy({ ...base, ...patch })).toBeNull();
    }

    for (const key of ["lowBelow", "highAt", "flagAt", "historyCap"] as const) {
      for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(parsePolicy({ ...base, [key]: value })).toBeNull();
      }
    }
  });

  it("rejects unknown versions, non-objects, and non-exact keys", () => {
    const base = rawPolicy();
    const missingTop = rawPolicy();
    expect(Reflect.deleteProperty(missingTop, "flagAt")).toBe(true);

    const missingRuleKey = rawPolicy();
    expect(Reflect.deleteProperty(missingRuleKey.rules.movement, "low")).toBe(true);

    const missingGroup: Record<string, unknown> = { ...base.rules };
    expect(Reflect.deleteProperty(missingGroup, "scroll")).toBe(true);

    for (const raw of [
      null,
      undefined,
      true,
      3,
      "lab-v2-1",
      [],
      new Date(),
      { ...base, version: "lab-v2" },
      { ...base, version: "" },
      { ...base, extra: 1 },
      missingTop,
      { ...base, rules: null },
      { ...base, rules: [] },
      { ...base, rules: { ...base.rules, extra: rule(1, 2, "above") } },
      { ...base, rules: missingGroup },
      { ...base, rules: { ...base.rules, movement: { ...base.rules.movement, extra: 1 } } },
      { ...base, rules: { ...base.rules, movement: { weight: 1, low: 3, high: 8 } } },
      missingRuleKey,
    ]) {
      expect(parsePolicy(raw)).toBeNull();
    }
  });

  it("rejects invalid rules, total overflow, and all-disabled policies", () => {
    const base = rawPolicy();
    const sample = { weight: 1, low: 3, high: 8, direction: "above" };
    const invalidRules: unknown[] = [
      undefined,
      5,
      "rule",
      [],
      {},
      { ...sample, weight: 0 },
      { ...sample, weight: -0 },
      { ...sample, weight: -1 },
      { ...sample, low: 9, high: 3 },
      { ...sample, low: 3, high: 3 },
      { ...sample, direction: "up" },
    ];
    for (const key of ["weight", "low", "high"] as const) {
      for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        invalidRules.push({ ...sample, [key]: value });
      }
    }
    for (const candidate of invalidRules) {
      expect(parsePolicy({
        ...base,
        rules: { ...base.rules, movement: candidate },
      })).toBeNull();
    }

    const huge = { ...sample, weight: Number.MAX_VALUE };
    expect(parsePolicy({
      ...base,
      rules: { ...base.rules, movement: huge, contact: huge },
    })).toBeNull();
    expect(parsePolicy({
      ...base,
      rules: {
        movement: null,
        contact: null,
        keyboard: null,
        scroll: null,
        timing: null,
        sequence: null,
      },
    })).toBeNull();

    expect(parsePolicy({ ...base, rules: { ...base.rules, movement: huge } })).not.toBeNull();
    expect(parsePolicy({
      ...base,
      rules: { ...base.rules, movement: rule(-8, -3, "above") },
    })).not.toBeNull();
  });

  it("supports null per-rule disabling", () => {
    const base = rawPolicy();
    const parsed = mustParse({
      ...base,
      rules: { ...base.rules, contact: null, sequence: null },
    });
    expect(parsed.rules.contact).toBeNull();
    expect(parsed.rules.sequence).toBeNull();
    expect(parsed.rules.movement).not.toBeNull();
    expect(Object.isFrozen(parsed.rules)).toBe(true);
  });

  it("deep freezes a fresh copy", () => {
    const raw = rawPolicy();
    const parsed = mustParse(raw);

    expect(parsed).not.toBe(raw);
    expect(parsed.rules).not.toBe(raw.rules);
    expect(parsed.rules.movement).not.toBe(raw.rules.movement);
    expect(Object.isFrozen(parsed)).toBe(true);
    expect(Object.isFrozen(parsed.rules)).toBe(true);
    for (const group of GROUPS) {
      const item = parsed.rules[group];
      if (item !== null) expect(Object.isFrozen(item)).toBe(true);
    }

    raw.lowBelow = 0.2;
    raw.rules.movement.weight = 9;
    expect(parsed.lowBelow).toBe(0.35);
    expect(parsed.rules.movement?.weight).toBe(1);

    expect(Reflect.set(parsed, "lowBelow", 0.1)).toBe(false);
    expect(Reflect.set(parsed.rules, "contact", null)).toBe(false);
    const movement = parsed.rules.movement;
    if (movement !== null) {
      expect(Reflect.set(movement, "weight", 5)).toBe(false);
    }
    expect(parsed.lowBelow).toBe(0.35);
    expect(parsed.rules.contact).not.toBeNull();
    expect(parsed.rules.movement?.weight).toBe(1);
  });
});

describe("ruleValue", () => {
  it("computes direction-aware clamped linear ramps", () => {
    const above = rule(3, 8, "above");
    expect(ruleValue(above, 0)).toBe(0);
    expect(ruleValue(above, 3)).toBe(0);
    expect(ruleValue(above, 5.5)).toBe(0.5);
    expect(ruleValue(above, 8)).toBe(1);
    expect(ruleValue(above, 20)).toBe(1);

    const below = rule(15, 70, "below");
    expect(ruleValue(below, 0)).toBe(1);
    expect(ruleValue(below, 15)).toBe(1);
    expect(ruleValue(below, 42.5)).toBe(0.5);
    expect(ruleValue(below, 70)).toBe(0);
    expect(ruleValue(below, 200)).toBe(0);
  });

  it("rejects negative and non-finite input values", () => {
    const item = rule(1, 2, "above");
    for (const value of [
      -1,
      -Number.MIN_VALUE,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      expect(ruleValue(item, value)).toBeNull();
    }
  });
});
