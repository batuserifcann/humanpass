import { describe, expect, it } from "vitest";
import type { StudyTaskId } from "@/lib/study/contracts";
import { scoreGroups } from "@/lib/risk/v2/score";
import type { Facts, Group, GroupFact } from "@/lib/risk/v2/quality";

const TASK: StudyTaskId = "catalog_search";

type RuleInput = {
  weight: number;
  low: number;
  high: number;
  direction: "above" | "below";
};

type PolicyInput = {
  version: string;
  lowBelow: number;
  highAt: number;
  flagAt: number;
  historyCap: number;
  rules: Record<Group, RuleInput | null>;
};

function makeRule(weight = 1): RuleInput {
  return { weight, low: 0, high: 100, direction: "above" };
}

function makePolicy(weights: Partial<Record<Group, number>> = {}): PolicyInput {
  return {
    version: "lab-v2-1",
    lowBelow: 0.25,
    highAt: 0.75,
    flagAt: 0.5,
    historyCap: 0.05,
    rules: {
      movement: makeRule(weights.movement ?? 1),
      contact: makeRule(weights.contact ?? 1),
      keyboard: makeRule(weights.keyboard ?? 1),
      scroll: makeRule(weights.scroll ?? 1),
      timing: makeRule(weights.timing ?? 1),
      sequence: makeRule(weights.sequence ?? 1),
    },
  };
}

function disable(policy: PolicyInput, ...groups: Group[]): PolicyInput {
  const rules: Record<Group, RuleInput | null> = { ...policy.rules };
  for (const group of groups) rules[group] = null;
  return { ...policy, rules };
}

function fact(source: string, n = 2): GroupFact {
  return { status: "measured", n, source };
}

function makeFacts(entries: Partial<Record<Group, GroupFact>>): Facts {
  const missing: GroupFact = { status: "missing", n: 0, source: "" };
  return {
    movement: entries.movement ?? missing,
    contact: entries.contact ?? missing,
    keyboard: entries.keyboard ?? missing,
    scroll: entries.scroll ?? missing,
    timing: entries.timing ?? missing,
    sequence: entries.sequence ?? missing,
  };
}

function makeValues(
  entries: Partial<Record<Group, number | null>> = {},
): Record<Group, number | null> {
  return {
    movement: entries.movement ?? null,
    contact: entries.contact ?? null,
    keyboard: entries.keyboard ?? null,
    scroll: entries.scroll ?? null,
    timing: entries.timing ?? null,
    sequence: entries.sequence ?? null,
  };
}

describe("scoreGroups", () => {
  it("computes a weighted score and shares from normalized weights", () => {
    const policy = makePolicy({ movement: 3, contact: 1 });
    const facts = makeFacts({ movement: fact("move"), contact: fact("touch") });
    const result = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 80, contact: 20 }),
      policy,
    );

    expect(result.state).toBe("scored");
    expect(result.version).toBe("lab-v2-1");
    expect(result.score).toBeCloseTo(0.65, 10);
    expect(result.band).toBe("medium");
    expect(result.flagged).toEqual(["movement"]);
    expect(result.corroborated).toBe(false);
    expect(result.reason).toBe("single_finding");
    expect(result.contributions).toHaveLength(2);
    expect(result.contributions[0]).toMatchObject({
      group: "movement",
      value: 80,
      weight: 3,
      signal: 0.8,
    });
    expect(result.contributions[0].share).toBeCloseTo(0.6, 10);
    expect(result.contributions[1]).toMatchObject({
      group: "contact",
      value: 20,
      weight: 1,
      signal: 0.2,
    });
    expect(result.contributions[1].share).toBeCloseTo(0.05, 10);
    expect(result.excluded).toEqual({
      keyboard: "missing",
      scroll: "missing",
      timing: "missing",
      sequence: "missing",
    });
  });

  it("applies inclusive band and flag boundaries", () => {
    const policy = makePolicy();
    const facts = makeFacts({ movement: fact("m"), contact: fact("c") });

    const atLow = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 25, contact: 25 }),
      policy,
    );
    expect(atLow.score).toBe(0.25);
    expect(atLow.band).toBe("medium");
    expect(atLow.flagged).toEqual([]);
    expect(atLow.reason).toBe("scored");

    const atHigh = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 75, contact: 75 }),
      policy,
    );
    expect(atHigh.score).toBe(0.75);
    expect(atHigh.band).toBe("high");
    expect(atHigh.flagged).toEqual(["movement", "contact"]);
    expect(atHigh.corroborated).toBe(true);
    expect(atHigh.reason).toBe("scored");

    const atFlag = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 50, contact: 0 }),
      policy,
    );
    expect(atFlag.score).toBe(0.25);
    expect(atFlag.band).toBe("medium");
    expect(atFlag.flagged).toEqual(["movement"]);
    expect(atFlag.corroborated).toBe(false);
    expect(atFlag.reason).toBe("single_finding");

    const below = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 24, contact: 0 }),
      policy,
    );
    expect(below.score).toBeCloseTo(0.12, 10);
    expect(below.band).toBe("low");
  });

  it("returns null score with explicit reasons when facts or values are missing", () => {
    const policy = makePolicy();
    const noFacts = scoreGroups(TASK, null, makeValues(), policy);

    expect(noFacts).toMatchObject({
      state: "insufficient",
      score: null,
      band: null,
      version: "lab-v2-1",
      reason: "missing_facts",
      flagged: [],
      corroborated: false,
      contributions: [],
    });
    expect(noFacts.excluded).toEqual({
      movement: "missing",
      contact: "missing",
      keyboard: "missing",
      scroll: "missing",
      timing: "missing",
      sequence: "missing",
    });

    const twoFacts = makeFacts({ movement: fact("m"), contact: fact("c") });
    const oneMissing = scoreGroups(
      TASK,
      twoFacts,
      makeValues({ movement: 100, contact: null }),
      policy,
    );
    expect(oneMissing.state).toBe("insufficient");
    expect(oneMissing.score).toBeNull();
    expect(oneMissing.band).toBeNull();
    expect(oneMissing.reason).toBe("missing_values");
    expect(oneMissing.excluded.contact).toBe("missing");
    expect(oneMissing.contributions).toEqual([]);

    const threeFacts = makeFacts({
      movement: fact("m"),
      contact: fact("c"),
      keyboard: fact("k"),
    });
    const stillScored = scoreGroups(
      TASK,
      threeFacts,
      makeValues({ movement: 100, contact: null, keyboard: 100 }),
      policy,
    );
    expect(stillScored.state).toBe("scored");
    expect(stillScored.score).toBe(1);
    expect(stillScored.band).toBe("high");
    expect(stillScored.flagged).toEqual(["movement", "keyboard"]);
    expect(stillScored.excluded.contact).toBe("missing");
    expect(stillScored.contributions.map((item) => item.group)).toEqual([
      "movement",
      "keyboard",
    ]);
  });

  it("requires at least two usable groups", () => {
    const policy = makePolicy();
    const facts = makeFacts({ movement: fact("m") });
    const result = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 100 }),
      policy,
    );

    expect(result.state).toBe("insufficient");
    expect(result.score).toBeNull();
    expect(result.band).toBeNull();
    expect(result.version).toBe("lab-v2-1");
    expect(result.reason).toBe("insufficient_groups");
    expect(result.contributions).toEqual([]);
    expect(result.excluded.contact).toBe("missing");
    expect(result.excluded.movement).toBeUndefined();
  });

  it("excludes dependent groups sharing a source", () => {
    const policy = makePolicy();
    const facts = makeFacts({
      movement: fact("shared"),
      contact: fact("shared"),
    });
    const result = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 100, contact: 100 }),
      policy,
    );

    expect(result.state).toBe("insufficient");
    expect(result.score).toBeNull();
    expect(result.reason).toBe("insufficient_groups");
    expect(result.excluded.contact).toBe("dependent");
    expect(result.excluded.movement).toBeUndefined();
    expect(result.contributions).toEqual([]);
  });

  it("labels disabled rules, keeps them out of the denominator, and lets enabled groups claim sources", () => {
    const policy = disable(makePolicy(), "movement");
    const facts = makeFacts({
      movement: fact("shared"),
      contact: fact("shared"),
      keyboard: fact("keyboard"),
    });
    const result = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 100, contact: 80, keyboard: 60 }),
      policy,
    );

    expect(result.state).toBe("scored");
    expect(result.excluded.movement).toBe("disabled");
    expect(result.contributions.map((item) => item.group)).toEqual([
      "contact",
      "keyboard",
    ]);
    expect(result.score).toBeCloseTo(0.7, 10);
    expect(result.contributions[0].share).toBeCloseTo(0.4, 10);
    expect(result.contributions[1].share).toBeCloseTo(0.3, 10);
    expect(result.flagged).toEqual(["contact", "keyboard"]);
    expect(result.corroborated).toBe(true);
    expect(result.band).toBe("medium");
  });

  it("keeps a single high finding uncorroborated even in the high band", () => {
    const policy = makePolicy({ movement: 4, contact: 1, keyboard: 1 });
    const facts = makeFacts({
      movement: fact("m"),
      contact: fact("c"),
      keyboard: fact("k"),
    });
    const result = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 100, contact: 40, keyboard: 40 }),
      policy,
    );

    expect(result.score).toBeCloseTo(0.8, 10);
    expect(result.band).toBe("high");
    expect(result.flagged).toEqual(["movement"]);
    expect(result.corroborated).toBe(false);
    expect(result.reason).toBe("single_finding");
  });

  it("corroborates two or more flagged groups without changing the scored reason", () => {
    const facts = makeFacts({
      movement: fact("m"),
      contact: fact("c"),
      keyboard: fact("k"),
    });
    const result = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: 100, contact: 60, keyboard: 20 }),
      makePolicy(),
    );

    expect(result.state).toBe("scored");
    expect(result.score).toBeCloseTo(0.6, 10);
    expect(result.band).toBe("medium");
    expect(result.flagged).toEqual(["movement", "contact"]);
    expect(result.corroborated).toBe(true);
    expect(result.reason).toBe("scored");
  });

  it("rejects malformed policy, invalid integrity, malformed facts, and nonfinite usable values", () => {
    const policy = makePolicy();
    const facts = makeFacts({ movement: fact("m"), contact: fact("c") });
    const values = makeValues({ movement: 50, contact: 50 });

    const malformed = scoreGroups(TASK, facts, values, {
      version: "lab-v2-1",
    });
    expect(malformed.state).toBe("invalid");
    expect(malformed.score).toBeNull();
    expect(malformed.band).toBeNull();
    expect(malformed.version).toBeNull();
    expect(malformed.reason).toBe("invalid_policy");
    expect(malformed.contributions).toEqual([]);

    const integrity = scoreGroups(TASK, facts, values, policy, "invalid");
    expect(integrity.state).toBe("invalid");
    expect(integrity.version).toBe("lab-v2-1");
    expect(integrity.reason).toBe("invalid_integrity");
    expect(integrity.excluded.movement).toBe("invalid");
    expect(integrity.excluded.contact).toBe("invalid");

    const badFacts = makeFacts({
      movement: fact(""),
      contact: fact("c"),
    });
    const factsInvalid = scoreGroups(TASK, badFacts, values, policy);
    expect(factsInvalid.state).toBe("invalid");
    expect(factsInvalid.reason).toBe("invalid_facts");

    const nonfinite = scoreGroups(
      TASK,
      facts,
      makeValues({ movement: Number.NaN, contact: 50 }),
      policy,
    );
    expect(nonfinite.state).toBe("invalid");
    expect(nonfinite.reason).toBe("invalid_value");
    expect(nonfinite.score).toBeNull();
    expect(nonfinite.excluded.movement).toBe("invalid");
    expect(nonfinite.contributions).toEqual([]);

    const ignored = scoreGroups(
      TASK,
      facts,
      makeValues({
        movement: 100,
        contact: 100,
        keyboard: Number.POSITIVE_INFINITY,
      }),
      policy,
    );
    expect(ignored.state).toBe("scored");
    expect(ignored.score).toBe(1);
  });

  it("is deterministic on replay and does not copy raw source metadata", () => {
    const policy = makePolicy();
    const facts = makeFacts({
      movement: fact("raw-secret-source"),
      contact: fact("other-source"),
      keyboard: fact("third-source"),
    });
    const values = makeValues({ movement: 90, contact: 70, keyboard: 40 });
    const first = scoreGroups(TASK, facts, values, policy);
    const second = scoreGroups(TASK, facts, values, policy);

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    expect(first.contributions.map((item) => item.group)).toEqual([
      "movement",
      "contact",
      "keyboard",
    ]);
    expect(first.flagged).toEqual(["movement", "contact"]);
    expect(Object.keys(first.excluded)).toEqual([
      "scroll",
      "timing",
      "sequence",
    ]);
    expect(JSON.stringify(first)).not.toContain("raw-secret-source");
  });
});
