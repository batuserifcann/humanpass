import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LAB_POLICY } from "@/lib/risk/v2/policy";
import { sourceDigest } from "@/research/measurement-matrix";
import {
  CRITERIA,
  blankGate,
  requireGate,
  requireIndependent,
  type Criterion,
  type GateCheck,
} from "@/research/risk-v2-gate";

const SOURCE = "a".repeat(64);
const CURRENT_SOURCE = sourceDigest();
const ORIGINAL_ENV = { ...process.env };
const BASE_ENV = {
  HUMANPASS_RISK_MODE: "independent",
  HUMANPASS_STUDY_PHASE: "rehearsal",
  HUMANPASS_MEASUREMENTS: "1",
  HUMANPASS_BLIND: "0",
};

function evidenceFor(name: Criterion): string {
  return `${name} verified locally`;
}

function passedChecks(): GateCheck[] {
  return CRITERIA.map((name) => ({
    name,
    status: "passed",
    evidence: evidenceFor(name),
  }));
}

function rawChecks(): Record<string, unknown>[] {
  return CRITERIA.map((name) => ({
    name,
    status: "passed",
    evidence: evidenceFor(name),
  }));
}

function rawGate(source = SOURCE): Record<string, unknown> {
  return { version: LAB_POLICY.version, source, checks: rawChecks() };
}

function gateWith(checks: unknown): Record<string, unknown> {
  return { version: LAB_POLICY.version, source: SOURCE, checks };
}

function independentGate(source = CURRENT_SOURCE): Record<string, unknown> {
  return { version: LAB_POLICY.version, source, checks: passedChecks() };
}

function restoreEnv(): void {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) delete process.env[key];
  }
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function clearGateEnv(): void {
  for (const key of Object.keys(process.env)) {
    const upper = key.toUpperCase();
    if (
      upper.startsWith("HUMANPASS_")
      || upper === "G3"
      || upper.startsWith("G3_")
      || upper.includes("_G3")
      || /^(?:ENABLE_)?(?:PAID|AGENT)(?:_ENABLED)?$/.test(upper)
    ) {
      delete process.env[key];
    }
  }
}

function expectIndependentFailure(pattern: RegExp): void {
  expect(() => requireIndependent(independentGate())).toThrow(pattern);
}

beforeEach(() => {
  restoreEnv();
  clearGateEnv();
  Object.assign(process.env, BASE_ENV);
});

afterEach(() => {
  restoreEnv();
});

describe("criteria and blankGate", () => {
  it("exports the fixed criteria in the required order", () => {
    expect(CRITERIA).toEqual([
      "consistency",
      "explanation",
      "missing",
      "transaction",
      "devices",
      "inputs",
      "performance",
      "comparison",
    ]);
    expect(new Set(CRITERIA).size).toBe(8);
  });

  it("returns a fresh all-not_run gate that never auto-approves", () => {
    const first = blankGate(SOURCE);
    expect(first).toEqual({
      source: SOURCE,
      version: LAB_POLICY.version,
      checks: CRITERIA.map((name) => ({ name, status: "not_run", evidence: "" })),
    });
    const second = blankGate(SOURCE);
    first.checks[0]!.status = "passed";
    expect(second.checks[0]!.status).toBe("not_run");
    expect(() => requireGate(blankGate(SOURCE), SOURCE)).toThrow(/status|passed/i);
  });
});

describe("requireGate", () => {
  it("accepts the valid current gate without mutating it", () => {
    const raw = rawGate();
    const snapshot = JSON.stringify(raw);
    expect(() => requireGate(raw, SOURCE)).not.toThrow();
    expect(JSON.stringify(raw)).toBe(snapshot);
  });

  it("accepts any order and evidence trimmed to exactly ten characters", () => {
    const checks = rawChecks().reverse();
    checks[0] = { ...checks[0]!, evidence: "evidence10" };
    expect(() => requireGate(gateWith(checks), SOURCE)).not.toThrow();
  });

  it("rejects non-object gate payloads", () => {
    for (const raw of [null, undefined, "gate", 42, []]) {
      expect(() => requireGate(raw, SOURCE)).toThrow(/object/i);
    }
  });

  it("rejects missing or non-current versions", () => {
    for (const version of ["lab-v2-2", "lab-v1-0", "", undefined, 1]) {
      expect(() => requireGate({ ...rawGate(), version }, SOURCE)).toThrow(/version/i);
    }
  });

  it("rejects invalid expected sources and mismatched gate sources", () => {
    expect(() => requireGate(rawGate(), "a".repeat(63))).toThrow(/source/i);
    expect(() => requireGate(rawGate(), "g".repeat(64))).toThrow(/source/i);
    expect(() => requireGate(rawGate("b".repeat(64)), SOURCE)).toThrow(/source/i);
    expect(() => requireGate({ ...rawGate(), source: "a".repeat(63) }, "a".repeat(63))).toThrow(/source/i);
    expect(() => requireGate({ ...rawGate(), source: 123 }, SOURCE)).toThrow(/source/i);
  });

  it("rejects missing, non-array, short, and oversized check lists", () => {
    expect(() => requireGate({ version: LAB_POLICY.version, source: SOURCE }, SOURCE)).toThrow(/8 unique criteria/i);
    expect(() => requireGate(gateWith("checks"), SOURCE)).toThrow(/8 unique criteria/i);
    expect(() => requireGate(gateWith(rawChecks().slice(0, 7)), SOURCE)).toThrow(/8 unique criteria/i);
    expect(() => requireGate(gateWith([...rawChecks(), rawChecks()[0]!]), SOURCE)).toThrow(/8 unique criteria/i);
  });

  it("rejects duplicate and unknown criterion names", () => {
    const duplicate = rawChecks();
    duplicate[7] = { ...duplicate[7]!, name: duplicate[0]!.name };
    expect(() => requireGate(gateWith(duplicate), SOURCE)).toThrow(/duplicate|unique/i);

    const unknown = rawChecks();
    unknown[0] = { ...unknown[0]!, name: "latency" };
    expect(() => requireGate(gateWith(unknown), SOURCE)).toThrow(/criterion|unknown/i);
  });

  it("rejects non-object check entries", () => {
    const checks: unknown[] = rawChecks();
    checks[0] = null;
    expect(() => requireGate(gateWith(checks), SOURCE)).toThrow(/check/i);
  });

  it("rejects every non-passed or missing status", () => {
    for (const status of ["not_run", "failed", "PASSED", "", undefined, 1]) {
      const checks = rawChecks();
      checks[0] = { ...checks[0]!, status };
      expect(() => requireGate(gateWith(checks), SOURCE)).toThrow(/status|passed/i);
    }
  });

  it("rejects missing, non-string, short, or whitespace-only evidence", () => {
    const evidences: unknown[] = [
      undefined,
      123,
      "",
      "short",
      "123456789",
      " ".repeat(20),
      "   short    ",
    ];
    for (const evidence of evidences) {
      const checks = rawChecks();
      checks[0] = { ...checks[0]!, evidence };
      expect(() => requireGate(gateWith(checks), SOURCE)).toThrow(/evidence|10 characters/i);
    }
  });
});

describe("requireIndependent", () => {
  it("accepts a current gate with the required independent rehearsal environment", () => {
    expect(() => requireIndependent(independentGate())).not.toThrow();
  });

  it("allows explicitly disabled G3, paid, and agent flags", () => {
    Object.assign(process.env, {
      HUMANPASS_G3: "",
      HUMANPASS_PAID_ENABLED: "0",
      HUMANPASS_AGENT_ENABLED: "false",
      HUMANPASS_STUDY_DB: "",
    });
    expect(() => requireIndependent(independentGate())).not.toThrow();
  });

  it("rejects a wrong or missing risk mode", () => {
    for (const mode of ["web", "v1", ""]) {
      process.env.HUMANPASS_RISK_MODE = mode;
      expectIndependentFailure(/HUMANPASS_RISK_MODE=independent/);
    }
    delete process.env.HUMANPASS_RISK_MODE;
    expectIndependentFailure(/HUMANPASS_RISK_MODE=independent/);
  });

  it("rejects a wrong or missing study phase", () => {
    for (const phase of ["production", "live", ""]) {
      process.env.HUMANPASS_STUDY_PHASE = phase;
      expectIndependentFailure(/HUMANPASS_STUDY_PHASE=rehearsal/);
    }
    delete process.env.HUMANPASS_STUDY_PHASE;
    expectIndependentFailure(/HUMANPASS_STUDY_PHASE=rehearsal/);
  });

  it("rejects measurements other than 1", () => {
    for (const value of ["0", "2", ""]) {
      process.env.HUMANPASS_MEASUREMENTS = value;
      expectIndependentFailure(/HUMANPASS_MEASUREMENTS=1/);
    }
    delete process.env.HUMANPASS_MEASUREMENTS;
    expectIndependentFailure(/HUMANPASS_MEASUREMENTS=1/);
  });

  it("rejects blind values other than 0", () => {
    for (const value of ["1", "true", ""]) {
      process.env.HUMANPASS_BLIND = value;
      expectIndependentFailure(/HUMANPASS_BLIND=0/);
    }
    delete process.env.HUMANPASS_BLIND;
    expectIndependentFailure(/HUMANPASS_BLIND=0/);
  });

  it("rejects any enabled G3 flag or G3 study group", () => {
    process.env.HUMANPASS_G3 = "1";
    expectIndependentFailure(/G3/);
    process.env.HUMANPASS_G3 = "0";
    expectIndependentFailure(/G3/);
    delete process.env.HUMANPASS_G3;
    process.env.HUMANPASS_STUDY_GROUP = "G3";
    expectIndependentFailure(/G3/);
  });

  it("rejects a custom HUMANPASS_STUDY_DB path", () => {
    process.env.HUMANPASS_STUDY_DB = "/tmp/custom-study.db";
    expectIndependentFailure(/HUMANPASS_STUDY_DB/);
  });

  it("rejects enabled paid modes", () => {
    for (const value of ["1", "true", "on"]) {
      process.env.HUMANPASS_PAID_ENABLED = value;
      expectIndependentFailure(/paid/i);
    }
  });

  it("rejects enabled agent modes", () => {
    for (const value of ["1", "true", "on"]) {
      process.env.HUMANPASS_AGENT_ENABLED = value;
      expectIndependentFailure(/agent/i);
    }
  });

  it("enforces the current source digest and passed gate before accepting the environment", () => {
    expect(() => requireIndependent(independentGate(SOURCE))).toThrow(/source/i);
    expect(() => requireIndependent({ ...independentGate(), version: "lab-v2-9" })).toThrow(/version/i);
    expect(() => requireIndependent(blankGate(CURRENT_SOURCE))).toThrow(/status|passed/i);
  });
});
