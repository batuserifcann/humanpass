import { describe, expect, it } from "vitest";
import type { MeasurementRow } from "@/research/measurement-report";
import { breakdown } from "@/research/measurement-breakdown";

const SIGNALS = ["acceleration", "keyboard", "motion", "reaction", "scroll", "touch"];

function summary(quality: Record<string, string>, methods: string[] = ["touch"]): MeasurementRow["summary"] {
  return { quality, sequence: { methods, transitions: [] } };
}

function states(value = "measured"): Record<string, string> {
  return {
    keyboard: value,
    motion: value,
    acceleration: value,
    touch: value,
    scroll: value,
    reaction: value,
  };
}

describe("breakdown", () => {
  it("counts missing rows against the plan to preserve every signal denominator", () => {
    const plan = [
      { task: "t1", scenario: "s1" },
      { task: "t1", scenario: "s1" },
      { task: "t2", scenario: "s1" },
    ];
    const rows = [{ task: "t1", scenario: "s1", summary: summary(states(), ["touch"]) }];
    const result = breakdown(rows, plan);

    expect(result.map((r) => [r.task, r.scenario])).toEqual([
      ["t1", "s1"],
      ["t2", "s1"],
    ]);
    for (const signal of SIGNALS) {
      expect(result[0]?.quality[signal]).toEqual({ measured: 1, missing: 1 });
      expect(result[1]?.quality[signal]).toEqual({ missing: 1 });
    }
    expect(result[0]?.methods).toEqual({ touch: 1 });
    expect(result[1]?.methods).toEqual({});
  });

  it("counts removed signal fields as missing and ignores unrequested signals", () => {
    const quality = states();
    delete quality.scroll;
    quality.extra = "measured";
    const [entry] = breakdown(
      [{ task: "t", scenario: "s", summary: summary(quality) }],
      [
        { task: "t", scenario: "s" },
        { task: "t", scenario: "s" },
      ]
    );

    expect(Object.keys(entry?.quality ?? {})).toEqual(SIGNALS);
    expect(entry?.quality.scroll).toEqual({ missing: 2 });
  });

  it("counts removed signal fields as missing without leaking extra signals", () => {
    const quality = states();
    delete quality.scroll;
    quality.extra = "measured";
    const [entry] = breakdown(
      [{ task: "t", scenario: "s", summary: summary(quality) }],
      [
        { task: "t", scenario: "s" },
        { task: "t", scenario: "s" },
      ]
    );

    expect(Object.keys(entry?.quality ?? {})).toEqual(SIGNALS);
    expect(entry?.quality.scroll).toEqual({ missing: 2 });
    expect(entry?.quality.keyboard).toEqual({ measured: 1, missing: 1 });
    expect(entry?.quality).not.toHaveProperty("extra");
  });

  it("counts unknown methods only when a supplied row has no known method", () => {
    const rows = [
      { task: "t", scenario: "s", summary: summary({ ...states(), keyboard: "unknown" }, []) },
      { task: "t", scenario: "s", summary: summary(states(), ["unknown"]) },
      { task: "t", scenario: "s", summary: summary(states(), ["touch", "keyboard", "unknown"]) },
    ];
    const plan = rows.map(({ task, scenario }) => ({ task, scenario }));
    const [entry] = breakdown(rows, plan);

    expect(entry?.methods).toEqual({ keyboard: 1, touch: 1, unknown: 2 });
    expect(entry?.quality.keyboard).toEqual({ measured: 2, unknown: 1 });
  });

  it("produces stable sorted output independent of input order", () => {
    const plan = [
      { task: "b", scenario: "s2" },
      { task: "a", scenario: "s2" },
      { task: "a", scenario: "s1" },
      { task: "b", scenario: "s2" },
    ];
    const rows = [
      { task: "b", scenario: "s2", summary: summary(states(), ["touch", "mouse"]) },
      { task: "a", scenario: "s1", summary: summary(states("insufficient"), ["keyboard"]) },
    ];
    const forward = breakdown(rows, plan);
    const shuffledRows = [...rows].reverse().map((r) => ({
      ...r,
      summary: summary(
        Object.fromEntries(Object.entries(r.summary.quality).reverse()),
        [...r.summary.sequence.methods].reverse()
      ),
    }));
    const backward = breakdown(shuffledRows, [...plan].reverse());

    expect(backward).toEqual(forward);
    expect(JSON.stringify(backward)).toBe(JSON.stringify(forward));
    expect(forward.map((r) => `${r.task}:${r.scenario}`)).toEqual(["a:s1", "a:s2", "b:s2"]);
    expect(forward[1]).toMatchObject({ expected: 1, observed: 0, methods: {} });
    for (const signal of SIGNALS) {
      expect(forward[1]?.quality[signal]).toEqual({ missing: 1 });
    }
    expect(Object.keys(forward[2]?.methods ?? {})).toEqual(["mouse", "touch"]);
    expect(plan[0]).toEqual({ task: "b", scenario: "s2" });
  });
});
