import { describe, expect, it } from "vitest";
import { chooseKind, makeChallenge, matchesAnswer } from "@/lib/risk/v2/challenges";
import type { ChallengeContext, ChallengeKind } from "@/lib/risk/v2/challenges";

const KINDS: ChallengeKind[] = ["context", "order", "logic", "interaction", "accessible", "math"];
const TASKS: ChallengeContext["taskId"][] = ["catalog_search", "synthetic_form", "sample_vote"];
const BANDS: ChallengeContext["band"][] = ["low", "medium", "high", null];
const METHODS: ChallengeContext["method"][] = ["keyboard", "touch", "mouse", "pen", "unknown"];
const PRODUCTS: ChallengeContext["product"][] = ["kalem", "kitap", "defter", null];
const PRODUCT_TEXT = { kalem: "pen", kitap: "book", defter: "notebook" } as const;
const VOTE_OPTIONS = ["yes", "no", "vote", "a", "b", "c"];

function prng(seed: number): (n: number) => number {
  let state = seed >>> 0;
  return (n: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

function ctxOf(overrides: Partial<ChallengeContext> = {}): ChallengeContext {
  return { taskId: "catalog_search", band: "low", method: "mouse", product: null, ...overrides };
}

function oracle(kind: ChallengeKind, prompt: string, options: string[], product: ChallengeContext["product"]): string[] {
  if (kind === "order") return [...options].sort((a, b) => a.localeCompare(b, "en"));
  if (kind === "logic") {
    const m = /between (\d+) and (\d+)/.exec(prompt);
    const lo = Number(m?.[1]);
    const hi = Number(m?.[2]);
    return options.filter((o) => /^\d+$/.test(o) && Number(o) > lo && Number(o) < hi);
  }
  if (kind === "math") {
    const m = /sum of (\d+) and (\d+)/.exec(prompt);
    const sum = Number(m?.[1]) + Number(m?.[2]);
    return options.filter((o) => Number(o) === sum);
  }
  if (kind === "context") return options.filter((o) => product !== null && o === PRODUCT_TEXT[product]);
  return options.filter((o) => prompt.includes(o));
}

describe("chooseKind selection paths", () => {
  it("follows method, band, product and task rules deterministically without math or context fallback", () => {
    for (const taskId of TASKS) {
      for (const band of BANDS) {
        for (const method of METHODS) {
          for (const product of PRODUCTS) {
            const ctx: ChallengeContext = { taskId, band, method, product };
            const kind = chooseKind(ctx);
            expect(chooseKind(ctx)).toBe(kind);
            expect(kind).not.toBe("math");
            if (method === "keyboard" || method === "unknown") expect(kind).toBe("accessible");
            else if (band === "high") expect(kind).toBe("order");
            else if (product !== null) expect(kind).toBe("context");
            else expect(["interaction", "logic"]).toContain(kind);

            if (product === null) expect(chooseKind({ ...ctx, band: "medium", method: "pen" })).not.toBe("context");
            expect(chooseKind({ ...ctx, band: null, product: null, method: "pen" })).toBe(
              taskId === "sample_vote" ? "interaction" : "logic",
            );
            expect(chooseKind({ ...ctx, band: "low", product: null, method: "mouse" })).toBe("interaction");
            expect(chooseKind({ ...ctx, band: "medium", product: null, method: "touch" })).toBe(
              taskId === "sample_vote" ? "interaction" : "logic",
            );
            expect(makeChallenge(ctx, kind, prng(11))).not.toBeNull();
          }
        }
      }
    }
  });
});

describe("makeChallenge generation", () => {
  it("returns null only for context without known product and never falls back", () => {
    for (const taskId of TASKS) {
      for (const method of METHODS) {
        for (const kind of KINDS) {
          for (const product of PRODUCTS) {
            const ctx = ctxOf({ taskId, method, product, band: "high" });
            const result = makeChallenge(ctx, kind, prng(3));
            expect(result === null).toBe(kind === "context" && product === null);
          }
        }
      }
    }
    for (const product of PRODUCTS) {
      const ctx = ctxOf({ product });
      expect(makeChallenge(ctx, "context", () => 0) === null).toBe(product === null);
      expect(makeChallenge(ctx, "context", () => 999) === null).toBe(product === null);
    }
  });

  it("produces unique solvable answers verified by independent oracles and clean public questions", () => {
    const draws = [prng(1), prng(77), () => 0, (n: number) => n - 1];
    for (const draw of draws) {
      for (const taskId of TASKS) {
        for (const method of METHODS) {
          for (const kind of KINDS) {
            const product = kind === "context" ? "kalem" : null;
            const ctx = ctxOf({ taskId, method, product });
            const result = makeChallenge(ctx, kind, draw);
            expect(result).not.toBeNull();
            if (result === null) continue;
            const { question, answer } = result;
            expect(question.kind).toBe(kind);
            expect(Object.keys(question).sort()).toEqual(["count", "kind", "options", "prompt"]);
            expect(JSON.stringify(question)).not.toContain("answer");
            expect(question.count).toBe(answer.length);
            expect(question.count).toBe(kind === "order" ? 3 : 1);
            expect(new Set(question.options).size).toBe(question.options.length);
            expect(new Set(answer).size).toBe(answer.length);
            expect(answer.every((a) => a.length > 0)).toBe(true);

            const expected = oracle(kind, question.prompt, question.options, product);
            expect(expected).toEqual(answer);
            if (kind !== "order") expect(expected).toHaveLength(1);
            if (kind === "context") {
              expect(product).not.toBeNull();
              expect(product !== null && question.prompt.includes(PRODUCT_TEXT[product])).toBe(true);
            }
            for (const opt of question.options) expect(VOTE_OPTIONS).not.toContain(opt.toLocaleLowerCase("en"));
            expect(matchesAnswer(answer, answer)).toBe(true);
          }
        }
      }
    }
  });

  it("covers math, logic, order and accessible independent oracle details explicitly", () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const math = makeChallenge(ctxOf(), "math", prng(seed));
      if (math === null) throw new Error("math bekleniyor");
      const m = /sum of (\d+) and (\d+)/.exec(math.question.prompt);
      const a = Number(m?.[1]);
      const b = Number(m?.[2]);
      expect(Number.isInteger(a) && a >= 1 && a <= 9).toBe(true);
      expect(Number.isInteger(b) && b >= 1 && b <= 9).toBe(true);
      expect(math.answer).toEqual([String(a + b)]);
      expect(math.question.options).toContain(String(a + b));

      const order = makeChallenge(ctxOf(), "order", prng(seed));
      if (order === null) throw new Error("order bekleniyor");
      expect([...order.question.options].sort((x, y) => x.localeCompare(y, "en"))).toEqual(order.answer);

      const logic = makeChallenge(ctxOf(), "logic", prng(seed));
      if (logic === null) throw new Error("logic bekleniyor");
      expect(oracle("logic", logic.question.prompt, logic.question.options, null)).toEqual(logic.answer);

      const accessible = makeChallenge(ctxOf({ method: "keyboard" }), "accessible", prng(seed));
      if (accessible === null) throw new Error("accessible bekleniyor");
      expect(chooseKind(ctxOf({ method: "keyboard" }))).toBe("accessible");
      expect(chooseKind(ctxOf({ method: "unknown" }))).toBe("accessible");
    }
  });

  it("is deterministic across draw sources and uses draw variability", () => {
    const factories: Array<() => (n: number) => number> = [
      () => prng(1),
      () => prng(9876),
      () => () => 0,
      () => (n) => n - 1,
      () => {
        let i = 0;
        return (n) => (i++ * 7) % n;
      },
    ];
    for (const makeDraw of factories) {
      for (const kind of KINDS) {
        const ctx = ctxOf({ product: "kitap", method: "touch", band: "medium" });
        expect(makeChallenge(ctx, kind, makeDraw())).toEqual(makeChallenge(ctx, kind, makeDraw()));
      }
    }
    for (const kind of KINDS) {
      const draw = prng(4242);
      const seen = new Set<string>();
      for (let i = 0; i < 40; i += 1) {
        seen.add(JSON.stringify(makeChallenge(ctxOf({ product: "kalem" }), kind, draw)));
      }
      expect(seen.size).toBeGreaterThan(1);
    }
  });
});

describe("matchesAnswer", () => {
  it("accepts exact ordered unique non-empty strings only", () => {
    expect(matchesAnswer(["a", "b"], ["a", "b"])).toBe(true);
    expect(matchesAnswer(["pen"], ["pen"])).toBe(true);
    expect(matchesAnswer(["A", "B"], ["b", "a"])).toBe(false);
    expect(matchesAnswer(["A", "B"], ["A", "A"])).toBe(false);
    expect(matchesAnswer(["A", "A"], ["A", "A"])).toBe(false);
    expect(matchesAnswer([], [])).toBe(false);
    expect(matchesAnswer(["A"], [])).toBe(false);
    expect(matchesAnswer([""], [""])).toBe(false);
    expect(matchesAnswer(["A"], ["  "])).toBe(false);
    expect(matchesAnswer(["A"], ["A", "B"])).toBe(false);
    expect(matchesAnswer(["A", "B"], ["A"])).toBe(false);
    expect(matchesAnswer(["A"], ["a"])).toBe(false);

    const bad: unknown[] = ["A", null, undefined, 1, { 0: "A", length: 1 }, ["A", 1], [1], [["A"]], new Set(["A"]), new String("A")];
    for (const value of bad) expect(matchesAnswer(["A"], value)).toBe(false);
  });

  it("rejects tampered responses on generated challenges", () => {
    for (const kind of KINDS) {
      const result = makeChallenge(ctxOf({ product: "kitap" }), kind, prng(9));
      if (result === null) throw new Error("challenge bekleniyor");
      const { answer } = result;
      expect(matchesAnswer(answer, [...answer].reverse())).toBe(kind === "order" ? false : true);
      expect(matchesAnswer(answer, [...answer, ...answer])).toBe(false);
      expect(matchesAnswer(answer, answer.map(() => ""))).toBe(false);
      const wrong = result.question.options.find((o) => o !== answer[0]) ?? "yok";
      expect(matchesAnswer(answer, [wrong])).toBe(false);
    }
    const order = makeChallenge(ctxOf(), "order", prng(5));
    if (order === null) throw new Error("order bekleniyor");
    const [a = "", b = "", c = ""] = order.answer;
    expect(matchesAnswer(order.answer, [b, a, c])).toBe(false);
    expect(matchesAnswer(order.answer, [a, a, b])).toBe(false);
  });
});
