import { describe, expect, it } from "vitest";
import { buildEvidence, type FrozenEvidence } from "@/lib/risk/v2/evidence";
import { evaluateQuality } from "@/lib/risk/v2/quality";
import { deriveSignals } from "@/lib/risk/v2/signals";

type TaskId = "catalog_search" | "synthetic_form" | "sample_vote";
type RawMark = { kind: string; method: string; at: number };

const mark = (kind: string, method: string, at: number): RawMark => ({
  kind,
  method,
  at,
});

function boundary(taskId: TaskId, seq = 1) {
  return {
    studySessionId: "session-1",
    operationId: "op-1",
    assessmentId: "assessment-1",
    taskId,
    assessedAtMs: 1000,
    seq,
    loss: seq === 0 ? "missing" : null,
    featureVersion: "behavior-v2",
  };
}

function payload(durationMs: number, marks: RawMark[]) {
  return { version: 2, operationId: "op-1", durationMs, marks, buckets: [] };
}

function evidence(taskId: TaskId, body: unknown, seq = 1): FrozenEvidence {
  const built = buildEvidence(boundary(taskId, seq), body);
  if (built === null) throw new Error("invalid evidence fixture");
  return built;
}

function signalsFor(taskId: TaskId, body: unknown) {
  const result = deriveSignals(evidence(taskId, body));
  if (result.facts === null) throw new Error("expected facts");
  return { facts: result.facts, values: result.values };
}

const voteMarks = () => [
  mark("cue", "keyboard", 100),
  mark("press", "touch", 300),
  mark("release", "touch", 340),
  mark("activate", "touch", 345),
];

const keyboardMarks = () => [
  mark("cue", "keyboard", 200),
  mark("key", "keyboard", 500),
  mark("key", "keyboard", 620),
  mark("key", "keyboard", 800),
];

const clickKeyClickMarks = () => [
  mark("press", "touch", 200),
  mark("release", "touch", 240),
  mark("activate", "touch", 245),
  mark("key", "keyboard", 800),
  mark("press", "touch", 1200),
  mark("release", "touch", 1240),
  mark("activate", "touch", 1245),
];

describe("risk v2 signals", () => {
  it("freezes missing metrics to null signals", () => {
    const frozen = evidence("sample_vote", null, 0);
    const signals = deriveSignals(frozen);
    expect(signals).toEqual({
      facts: null,
      values: {
        movement: null,
        contact: null,
        keyboard: null,
        scroll: null,
        timing: null,
        sequence: null,
      },
    });
    const quality = evaluateQuality("sample_vote", signals.facts);
    expect(quality.state).toBe("insufficient");
    expect(quality.excluded.movement).toBe("missing");
  });

  it("keeps a single touch vote insufficient", () => {
    const { facts } = signalsFor(
      "sample_vote",
      payload(1200, voteMarks())
    );
    expect(facts.contact.status).toBe("measured");
    expect(facts.contact.source).toBe("contact");
    expect(facts.timing.status).toBe("measured");
    expect(facts.timing.source).toBe("contact");
    const quality = evaluateQuality("sample_vote", facts);
    expect(quality.used).toEqual(["contact"]);
    expect(quality.excluded.timing).toBe("dependent");
    expect(quality.state).toBe("insufficient");
  });

  it("accepts real keyboard rhythm with a cue and no mouse", () => {
    const { facts, values } = signalsFor(
      "synthetic_form",
      payload(2000, keyboardMarks())
    );
    expect(facts.keyboard.status).toBe("measured");
    expect(facts.keyboard.n).toBe(2);
    expect(facts.keyboard.source).toBe("keyboard");
    expect(facts.timing.status).toBe("measured");
    expect(facts.timing.source).toBe("timing");
    expect(values.keyboard).toBe(150);
    expect(values.timing).toBe(300);
    const quality = evaluateQuality("synthetic_form", facts);
    expect(quality.state).toBe("eligible");
    expect(quality.used).toContain("keyboard");
    expect(quality.used).toContain("timing");
    expect(quality.used).not.toContain("contact");
  });

  it("counts click/key/click transitions but ignores visibility gaps", () => {
    const clicks = signalsFor(
      "catalog_search",
      payload(2000, clickKeyClickMarks())
    );
    expect(clicks.facts.sequence.status).toBe("measured");
    expect(clicks.facts.sequence.n).toBe(2);
    expect(clicks.facts.sequence.source).toBe("sequence");
    expect(evaluateQuality("catalog_search", clicks.facts).state).toBe(
      "eligible"
    );

    const gaps = signalsFor(
      "catalog_search",
      payload(2000, [
        mark("key", "keyboard", 300),
        mark("blur", "touch", 600),
        mark("focus", "touch", 900),
        mark("hidden", "touch", 1000),
        mark("visible", "touch", 1500),
      ])
    );
    expect(gaps.facts.sequence.n).toBe(0);
    const quality = evaluateQuality("catalog_search", gaps.facts);
    expect(quality.used).not.toContain("sequence");
    expect(quality.state).toBe("insufficient");
  });

  it("is stable across replay", () => {
    const first = signalsFor(
      "synthetic_form",
      payload(2000, keyboardMarks())
    );
    const replay = signalsFor(
      "synthetic_form",
      payload(2000, keyboardMarks())
    );
    expect(replay).toEqual(first);
    const frozen = evidence(
      "synthetic_form",
      payload(2000, keyboardMarks())
    );
    expect(deriveSignals(frozen)).toEqual(deriveSignals(frozen));
  });
});
