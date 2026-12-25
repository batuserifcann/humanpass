import { describe, expect, it } from "vitest";
import {
  evaluateQuality,
  GROUPS,
  type Facts,
  type Group,
  type GroupFact,
} from "@/lib/risk/v2/quality";

function measured(n: number, source: string): GroupFact {
  return { status: "measured", n, source };
}

function factsWith(overrides: Partial<Record<Group, GroupFact>>): Facts {
  const base: Record<Group, GroupFact> = {
    movement: { status: "not_applicable", n: 0, source: "pointer" },
    contact: { status: "not_applicable", n: 0, source: "touch" },
    keyboard: { status: "not_applicable", n: 0, source: "keys" },
    scroll: { status: "not_applicable", n: 0, source: "wheel" },
    timing: { status: "not_applicable", n: 0, source: "clock" },
    sequence: { status: "not_applicable", n: 0, source: "events" },
  };
  return { ...base, ...overrides };
}

describe("evaluateQuality", () => {
  it("treats keyboard without mouse groups as insufficient alone", () => {
    const r = evaluateQuality("catalog_search", factsWith({ keyboard: measured(3, "keys") }));
    expect(r.state).toBe("insufficient");
    expect(r.used).toEqual(["keyboard"]);
    expect(r.excluded.movement).toBe("not_applicable");
    expect(r.excluded.contact).toBe("not_applicable");
    expect(r.excluded.scroll).toBe("not_applicable");
    expect(r.excluded).not.toHaveProperty("keyboard");
  });

  it("keeps a single touch group insufficient and applies catalog_search contact count", () => {
    const below = evaluateQuality("catalog_search", factsWith({ contact: measured(1, "touch") }));
    expect(below.state).toBe("insufficient");
    expect(below.used).toEqual([]);
    expect(below.excluded.contact).toBe("insufficient");

    const oneGroup = evaluateQuality("catalog_search", factsWith({ contact: measured(2, "touch") }));
    expect(oneGroup.state).toBe("insufficient");
    expect(oneGroup.used).toEqual(["contact"]);

    const twoGroups = evaluateQuality(
      "catalog_search",
      factsWith({ contact: measured(2, "touch"), keyboard: measured(2, "keys") }),
    );
    expect(twoGroups.state).toBe("eligible");
    expect(twoGroups.used).toEqual(["contact", "keyboard"]);
  });

  it("allows one contact and independent keyboard on form and vote but not catalog_search", () => {
    const facts = factsWith({
      contact: measured(1, "touch"),
      keyboard: measured(2, "keys"),
    });

    for (const task of ["synthetic_form", "sample_vote"] as const) {
      const r = evaluateQuality(task, facts);
      expect(r.state).toBe("eligible");
      expect(r.used).toEqual(["contact", "keyboard"]);
    }

    const catalog = evaluateQuality("catalog_search", facts);
    expect(catalog.state).toBe("insufficient");
    expect(catalog.used).toEqual(["keyboard"]);
    expect(catalog.excluded.contact).toBe("insufficient");
  });

  it("enforces group minimum counts and never allows timing alone", () => {
    const r = evaluateQuality(
      "catalog_search",
      factsWith({
        movement: measured(1, "mouse"),
        contact: measured(1, "touch"),
        keyboard: measured(1, "keys"),
        scroll: measured(1, "wheel"),
        timing: measured(1, "clock"),
        sequence: measured(1, "events"),
      }),
    );
    expect(r.state).toBe("insufficient");
    expect(r.used).toEqual(["timing"]);
    for (const group of GROUPS) {
      if (group !== "timing") expect(r.excluded[group]).toBe("insufficient");
    }
  });

  it("marks null facts missing and respects non-measured statuses", () => {
    const missing = evaluateQuality("catalog_search", null);
    expect(missing.state).toBe("insufficient");
    expect(missing.used).toEqual([]);
    for (const group of GROUPS) expect(missing.excluded[group]).toBe("missing");

    const statuses: Partial<Record<Group, GroupFact>> = {
      movement: { status: "not_applicable", n: 0, source: "" },
      contact: { status: "insufficient", n: 0, source: "" },
      keyboard: { status: "unknown", n: 0, source: "" },
      scroll: { status: "missing", n: 0, source: "" },
      timing: measured(1, "clock"),
    };
    const r = evaluateQuality("catalog_search", factsWith(statuses));
    expect(r.state).toBe("insufficient");
    expect(r.used).toEqual(["timing"]);
    expect(r.excluded).toEqual({
      movement: "not_applicable",
      contact: "insufficient",
      keyboard: "unknown",
      scroll: "missing",
      sequence: "not_applicable",
    });
    expect(Object.keys(r.excluded)).toEqual(GROUPS.filter((g) => g !== "timing"));
  });

  it("lets the first usable group claim a source and marks the rest dependent", () => {
    const r = evaluateQuality(
      "catalog_search",
      factsWith({
        movement: measured(1, "shared"),
        keyboard: measured(2, "shared"),
        timing: measured(1, "shared"),
        sequence: measured(2, "events"),
      }),
    );
    expect(r.state).toBe("eligible");
    expect(r.used).toEqual(["keyboard", "sequence"]);
    expect(r.excluded.movement).toBe("insufficient");
    expect(r.excluded.timing).toBe("dependent");
    expect(r.excluded).not.toHaveProperty("keyboard");
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    "rejects measured n=%s as invalid",
    (n) => {
      const r = evaluateQuality("catalog_search", factsWith({ keyboard: measured(n, "keys") }));
      expect(r.state).toBe("invalid");
      expect(r.used).toEqual([]);
      expect(r.excluded.keyboard).toBe("invalid");
    },
  );

  it("rejects blank source on measured facts as invalid", () => {
    const r = evaluateQuality("catalog_search", factsWith({ keyboard: measured(2, "   ") }));
    expect(r.state).toBe("invalid");
    expect(r.used).toEqual([]);
    expect(r.excluded.keyboard).toBe("invalid");
  });

  it("rejects missing group facts and missing measured sources as invalid", () => {
    const missingFact = evaluateQuality(
      "catalog_search",
      new Proxy(factsWith({}), {
        get(target, prop, receiver) {
          return prop === "keyboard" ? undefined : Reflect.get(target, prop, receiver);
        },
      }),
    );
    expect(missingFact.state).toBe("invalid");
    expect(missingFact.used).toEqual([]);
    expect(missingFact.excluded.keyboard).toBe("invalid");

    const missingSource = evaluateQuality(
      "catalog_search",
      new Proxy(factsWith({ keyboard: measured(2, "keys") }), {
        get(target, prop, receiver) {
          if (prop === "keyboard") return { status: "measured", n: 2 };
          return Reflect.get(target, prop, receiver);
        },
      }),
    );
    expect(missingSource.state).toBe("invalid");
    expect(missingSource.used).toEqual([]);
    expect(missingSource.excluded.keyboard).toBe("invalid");
  });

  it("never returns eligible for invalid integrity", () => {
    const facts = factsWith({
      movement: measured(2, "mouse"),
      keyboard: measured(2, "keys"),
    });
    const r = evaluateQuality("catalog_search", facts, "invalid");
    expect(r.state).toBe("invalid");
    expect(r.used).toEqual([]);
    for (const group of GROUPS) expect(r.excluded[group]).toBe("invalid");

    expect(evaluateQuality("catalog_search", facts).state).toBe("eligible");
    expect(evaluateQuality("catalog_search", null, "invalid").state).toBe("invalid");
  });
});
