import { describe, expect, it } from "vitest";
import { summarizeOperation } from "@/lib/study/server-features";
import { validMeasurement, type Mark, type Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { visit } from "@/tests/fixtures/measurement-v1";

const m: Measurement = {
  version: 2,
  operationId: "op-002",
  durationMs: 750,
  buckets: [],
  marks: [
    { at: 0, kind: "cue", method: "unknown" },
    { at: 10, kind: "key", method: "keyboard" },
    { at: 55, kind: "key", method: "keyboard" },
  ],
};
const v1 = () => summarizeOperation(visit, "op-002", 4);

describe("measurement cost", () => {
  it("keeps V1 invariant under V2 work and typical packet under 65536 bytes", () => {
    const before = v1();
    const wire = JSON.stringify(m);
    const parsed: unknown = JSON.parse(wire);
    if (!validMeasurement(parsed)) throw new Error("expected valid measurement");
    for (let i = 0; i < 50; i++) {
      expect(v1()).toEqual(before);
      summarize(parsed);
    }
    expect(Buffer.byteLength(wire)).toBeLessThan(65_536);
  });

  it("keeps a 2000-mark packet above 65536 bytes", () => {
    const marks: Mark[] = Array.from({ length: 2000 }, (_, i) => ({
      at: Math.floor(i / 3),
      kind: "key",
      method: "keyboard",
    }));
    const big: Measurement = { ...m, marks };
    expect(validMeasurement(big)).toBe(true);
    expect(Buffer.byteLength(JSON.stringify(big))).toBeGreaterThan(65_536);
  });
});
