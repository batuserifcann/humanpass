import { LAB_POLICY } from "@/lib/risk/v2/policy";
import { sourceDigest } from "@/research/measurement-matrix";

export const CRITERIA = [
  "consistency",
  "explanation",
  "missing",
  "transaction",
  "devices",
  "inputs",
  "performance",
  "comparison",
] as const;

export type Criterion = (typeof CRITERIA)[number];
export type GateCheck = {
  name: Criterion;
  status: "not_run" | "passed";
  evidence: string;
};
export type Gate = {
  source: string;
  version: string;
  checks: GateCheck[];
};

const HEX_64 = /^[0-9a-f]{64}$/i;
const CRITERIA_SET: ReadonlySet<string> = new Set<string>(CRITERIA);
const REQUIRED_ENV = [
  ["HUMANPASS_RISK_MODE", "independent"],
  ["HUMANPASS_STUDY_PHASE", "rehearsal"],
  ["HUMANPASS_MEASUREMENTS", "1"],
  ["HUMANPASS_BLIND", "0"],
] as const;
const OFF_VALUES = new Set(["", "0", "false", "off", "no", "none", "disabled"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function blankGate(source: string): Gate {
  return {
    source,
    version: LAB_POLICY.version,
    checks: CRITERIA.map((name) => ({ name, status: "not_run", evidence: "" })),
  };
}

export function requireGate(raw: unknown, source: string): void {
  if (!HEX_64.test(source)) throw new Error("Gate source must be a 64-character hex digest");
  if (!isRecord(raw)) throw new Error("Gate must be an object");
  if (raw.version !== LAB_POLICY.version) {
    throw new Error(`Gate version must be exactly ${LAB_POLICY.version}`);
  }
  if (raw.source !== source) {
    throw new Error("Gate source must match the current 64-character hex digest");
  }

  const rawChecksValue = raw.checks;
  if (!Array.isArray(rawChecksValue) || rawChecksValue.length !== CRITERIA.length) {
    throw new Error(`Gate checks must contain exactly ${CRITERIA.length} unique criteria`);
  }

  const checks: readonly unknown[] = rawChecksValue;
  const seen = new Set<string>();
  for (const check of checks) {
    if (!isRecord(check)) throw new Error("Each gate check must be an object");
    const { name, status, evidence } = check;
    if (typeof name !== "string" || !CRITERIA_SET.has(name)) {
      throw new Error(`Unknown gate criterion: ${String(name)}`);
    }
    if (seen.has(name)) throw new Error(`Duplicate gate criterion ${name}; names must be unique`);
    if (status !== "passed") throw new Error(`Gate criterion ${name} must have status "passed"`);
    if (typeof evidence !== "string" || evidence.trim().length < 10) {
      throw new Error(`Gate criterion ${name} needs descriptive evidence of at least 10 characters`);
    }
    seen.add(name);
  }
  if (seen.size !== CRITERIA.length) throw new Error("Gate checks must cover all 8 unique criteria");
}

function enabled(value: string | undefined): boolean {
  return value !== undefined && !OFF_VALUES.has(value.trim().toLowerCase());
}

function isG3(key: string, value: string | undefined): boolean {
  const name = key.toUpperCase();
  if (value !== undefined && name.startsWith("HUMANPASS_") && value.trim().toUpperCase() === "G3") {
    return true;
  }
  return name === "G3" || name.startsWith("G3_") || name.includes("_G3");
}

function isPaidOrAgent(key: string): boolean {
  const name = key.toUpperCase();
  if (name.startsWith("HUMANPASS_") && (name.includes("PAID") || name.includes("AGENT"))) return true;
  return /^(?:ENABLE_)?(?:PAID|AGENT)(?:_ENABLED)?$/.test(name);
}

function assertIndependentEnv(): void {
  const env = process.env;
  if (env.HUMANPASS_G3) {
    throw new Error("Independent gate forbids nonempty HUMANPASS_G3");
  }
  for (const [key, expected] of REQUIRED_ENV) {
    if (env[key] !== expected) throw new Error(`Independent gate requires ${key}=${expected}`);
  }
  for (const [key, value] of Object.entries(env)) {
    if (!enabled(value)) continue;
    if (isG3(key, value)) throw new Error(`Independent gate forbids G3 (${key})`);
    if (isPaidOrAgent(key)) {
      throw new Error(`Independent gate requires paid and agent modes disabled (${key})`);
    }
  }
  const db = env.HUMANPASS_STUDY_DB;
  if (db !== undefined && db.trim() !== "") {
    throw new Error("Independent gate forbids a custom HUMANPASS_STUDY_DB path");
  }
}

export function requireIndependent(raw: unknown): void {
  requireGate(raw, sourceDigest());
  assertIndependentEnv();
}
