import { describe, expect, it } from "vitest";
import { coverage, type MeasurementRow } from "@/research/measurement-report";
import { sourceDigest } from "@/research/measurement-matrix";
import { schedule, seeds } from "@/research/automation";
import { controllers } from "@/research/runners/scripted";

const row = (
  task: string,
  quality: Record<string, string>,
  methods: string[] = [],
  transitions: number[] = [],
  bytes = 0
): MeasurementRow => ({
  task,
  summary: { quality, sequence: { methods, transitions } },
  bytes,
});

const COVERAGE_KEYS = [
  "task",
  "rows",
  "quality",
  "methodCounts",
  "methods",
  "bytes",
  "transitions",
  "errors",
  "missing",
];

describe("coverage", () => {
  it("returns no groups for empty input", () => {
    expect(coverage([])).toEqual([]);
  });

  it("produces deterministic sorted task groups, method counts, and transitions", () => {
    const rows = [
      row("beta", { focus: "ok" }, ["type", "paste"], [1, 2], 120),
      row("alpha", { focus: "ok" }, ["type"], [1], 40),
      row("beta", { focus: "ok" }, ["type", "type"], [3], 30),
      row("alpha", { focus: "ok" }, [], [], 60),
    ];

    const report = coverage(rows);
    expect(report).toEqual([
      {
        task: "alpha",
        rows: 2,
        quality: { "focus:ok": 2 },
        methodCounts: { type: 1 },
        methods: 1,
        bytes: 100,
        transitions: 1,
        errors: 0,
        missing: 0,
      },
      {
        task: "beta",
        rows: 2,
        quality: { "focus:ok": 2 },
        methodCounts: { paste: 1, type: 3 },
        methods: 4,
        bytes: 150,
        transitions: 3,
        errors: 0,
        missing: 0,
      },
    ]);
    expect(coverage([...rows].reverse())).toEqual(report);

    for (const entry of report) {
      expect(Object.keys(entry.quality)).toEqual([...Object.keys(entry.quality)].sort());
      expect(Object.keys(entry.methodCounts)).toEqual([...Object.keys(entry.methodCounts)].sort());
    }
  });

  it("counts error and missing separately from not_applicable, unknown, and insufficient", () => {
    const report = coverage([
      row("t", { s4: "MISSING", s2: "Error", s3: "missing", s1: "error" }),
      row("t", {
        s4: "insufficient_evidence",
        s3: "insufficient",
        s2: "unknown",
        s1: "not_applicable",
      }),
    ]);

    expect(report).toEqual([
      {
        task: "t",
        rows: 2,
        quality: {
          "s1:error": 1,
          "s1:not_applicable": 1,
          "s2:Error": 1,
          "s2:unknown": 1,
          "s3:insufficient": 1,
          "s3:missing": 1,
          "s4:MISSING": 1,
          "s4:insufficient_evidence": 1,
        },
        methodCounts: {},
        methods: 0,
        bytes: 0,
        transitions: 0,
        errors: 2,
        missing: 2,
      },
    ]);
    expect(Object.keys(report[0]?.quality ?? {})).toEqual([
      "s1:error",
      "s1:not_applicable",
      "s2:Error",
      "s2:unknown",
      "s3:insufficient",
      "s3:missing",
      "s4:MISSING",
      "s4:insufficient_evidence",
    ]);
  });

  it("persists only aggregate coverage fields without identifying info", () => {
    const enriched = [
      {
        ...row("alpha", { focus: "ok" }, ["type"], [1], 10),
        studySessionId: "session-secret-001",
        participantId: "participant-secret-9",
        origin: "192.0.2.10",
        userAgent: "SyntheticAgent/1.0",
      },
    ];
    const report = coverage(enriched);
    expect(report).toHaveLength(1);

    for (const entry of report) {
      expect(Object.keys(entry).sort()).toEqual([...COVERAGE_KEYS].sort());
      expect(Object.keys(entry.quality)).toEqual(["focus:ok"]);
      expect(Object.keys(entry.methodCounts)).toEqual(["type"]);
    }

    const serialized = JSON.stringify(report);
    for (const secret of ["session-secret-001", "participant-secret-9", "192.0.2.10", "SyntheticAgent/1.0"]) {
      expect(serialized).not.toContain(secret);
    }
  });
});

describe("sourceDigest", () => {
  it("returns a stable sha256 hex digest", () => {
    const digest = sourceDigest();
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(sourceDigest()).toBe(digest);
  });
});

describe("schedule", () => {
  it("covers 4 families across 5 seeds with unique (seed, family) pairs", () => {
    expect(seeds).toHaveLength(5);
    expect(controllers).toHaveLength(4);
    expect(schedule).toHaveLength(20);

    const pairs = new Set(schedule.map(({ seed, family }) => `${seed}:${family}`));
    expect(pairs.size).toBe(20);
    expect(new Set(schedule.map((c) => c.seed))).toEqual(new Set(seeds));
    expect(new Set(schedule.map((c) => c.family)).size).toBe(4);

    for (const seed of seeds) {
      const families = schedule.filter((c) => c.seed === seed).map((c) => c.family);
      expect(families).toHaveLength(4);
      expect([...families].sort()).toEqual([...controllers].sort());
    }
  });
});
