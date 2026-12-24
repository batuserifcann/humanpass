import { Buffer } from "node:buffer";
import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import { assess } from "@/lib/risk/score";
import { summarizeOperation } from "@/lib/study/server-features";
import { buildEvidence } from "@/lib/risk/v2/evidence";
import { evaluateV2 } from "@/lib/risk/v2/evaluate";
import { sourceDigest } from "@/research/measurement-matrix";
import { visit, policy } from "@/tests/fixtures/measurement-v1";

const EPOCH = 1_700_000_000_000;
const WARMUP = 20;
const PAIRS = 200;
const ORDER = 1;

const makeMark = <K extends "cue" | "key", T extends "unknown" | "keyboard">(
  t: number,
  kind: K,
  tag: T,
) => ({
  at: t,
  kind,
  method: tag,
});

const v2Measurement = {
  durationMs: 500,
  version: 2 as const,
  operationId: "op-003",
  buckets: [],
  marks: [
    makeMark(0, "cue", "unknown"),
    makeMark(100, "key", "keyboard"),
    makeMark(160, "key", "keyboard"),
    makeMark(220, "key", "keyboard"),
  ],
};

const buildFrozen = () => {
  const result = buildEvidence(
    {
      studySessionId: visit.session.studySessionId,
      operationId: "op-003",
      assessmentId: "assessment-3",
      taskId: "sample_vote",
      assessedAtMs: EPOCH + 4000,
      seq: 1,
      loss: null,
      featureVersion: "behavior-v2",
    },
    v2Measurement,
  );
  if (!result) throw new Error("invalid evidence");
  return result;
};

const v1Evidence = summarizeOperation(visit, "op-003", 6).evidence;
const v1Context = {
  studySessionId: visit.session.studySessionId,
  operationId: "op-003",
  assessmentId: "op-003-6",
  assessedAtMs: EPOCH + 4000,
};

const runV1 = () => assess(v1Context, v1Evidence, policy);
const runBoth = () => {
  const v1 = runV1();
  const v2 = evaluateV2(buildFrozen(), ORDER);
  return { v1, v2 };
};

type V1Result = ReturnType<typeof runV1>;
type BothResult = ReturnType<typeof runBoth>;
type Timed<T> = {
  value: T;
  wallMs: number;
  cpuMicros: number;
  heapDeltaBytes: number;
};

const measureOnce = <T>(fn: () => T): Timed<T> => {
  const heapStart = process.memoryUsage().heapUsed;
  const cpuStart = process.cpuUsage();
  const wallStart = performance.now();
  const value = fn();
  const wallMs = performance.now() - wallStart;
  const cpu = process.cpuUsage(cpuStart);
  const heapDeltaBytes = process.memoryUsage().heapUsed - heapStart;
  return { value, wallMs, cpuMicros: cpu.user + cpu.system, heapDeltaBytes };
};

const round = (value: number): number => Number(value.toFixed(3));

const sampleAt = (values: readonly number[], index: number): number => {
  const value = values[index];
  if (value === undefined) {
    throw new Error("missing wall sample");
  }
  return value;
};

const wallSummary = (samples: readonly number[]) => {
  const n = samples.length;
  if (n === 0) {
    throw new Error("no wall samples");
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  const median =
    n % 2 === 0
      ? (sampleAt(sorted, mid - 1) + sampleAt(sorted, mid)) / 2
      : sampleAt(sorted, mid);
  const rank = Math.min(n, Math.max(1, Math.ceil((95 * n) / 100)));
  return { median: round(median), p95: round(sampleAt(sorted, rank - 1)) };
};

const baselineV1 = runV1();
const baselineV2 = evaluateV2(buildFrozen(), ORDER);
if (baselineV1.state !== "needs_verification" || baselineV2.state === "invalid") {
  throw new Error("unexpected baseline state");
}
const v1PacketBytes = Buffer.byteLength(JSON.stringify(v1Evidence), "utf8");
const v2PacketBytes = Buffer.byteLength(JSON.stringify(v2Measurement), "utf8");
const combinedPacketBytes = Buffer.byteLength(
  JSON.stringify({ v1: v1Evidence, v2: v2Measurement }),
  "utf8",
);

const heapBefore = process.memoryUsage().heapUsed;
for (let i = 0; i < WARMUP; i++) {
  const alone = runV1();
  const both = runBoth();
  if (
    !isDeepStrictEqual(alone, baselineV1) ||
    !isDeepStrictEqual(both.v1, baselineV1) ||
    !isDeepStrictEqual(both.v2, baselineV2)
  ) {
    throw new Error("warmup invariant failed");
  }
}

const wallV1: number[] = [];
const wallBoth: number[] = [];
const cpuV1: number[] = [];
const cpuBoth: number[] = [];
const heapV1: number[] = [];
const heapBoth: number[] = [];
const aloneResults: V1Result[] = [];
const combinedV1Results: V1Result[] = [];
const combinedV2Results: BothResult["v2"][] = [];
let cpuV1Micros = 0;
let cpuBothMicros = 0;

const record = (a: Timed<V1Result>, b: Timed<BothResult>) => {
  wallV1.push(a.wallMs);
  wallBoth.push(b.wallMs);
  cpuV1Micros += a.cpuMicros;
  cpuBothMicros += b.cpuMicros;
  cpuV1.push(a.cpuMicros);
  cpuBoth.push(b.cpuMicros);
  heapV1.push(a.heapDeltaBytes);
  heapBoth.push(b.heapDeltaBytes);
  aloneResults.push(a.value);
  combinedV1Results.push(b.value.v1);
  combinedV2Results.push(b.value.v2);
};

for (let i = 0; i < PAIRS; i++) {
  if (i % 2 === 0) {
    const a = measureOnce(runV1);
    const b = measureOnce(runBoth);
    record(a, b);
  } else {
    const b = measureOnce(runBoth);
    const a = measureOnce(runV1);
    record(a, b);
  }
}
const heapAfter = process.memoryUsage().heapUsed;

const replayV2 = evaluateV2(buildFrozen(), ORDER);
const v2StableReplay =
  isDeepStrictEqual(replayV2, baselineV2) &&
  isDeepStrictEqual(evaluateV2(buildFrozen(), ORDER), baselineV2);
const v1Invariant =
  isDeepStrictEqual(runV1(), baselineV1) &&
  isDeepStrictEqual(runBoth().v1, baselineV1);

let successfulPairs = 0;
for (let i = 0; i < PAIRS; i++) {
  const v1Ok =
    isDeepStrictEqual(aloneResults[i], baselineV1) &&
    isDeepStrictEqual(combinedV1Results[i], baselineV1);
  const v2Ok = isDeepStrictEqual(combinedV2Results[i], baselineV2);
  if (v1Ok && v2Ok) {
    successfulPairs += 1;
  }
}

if (
  !v1Invariant ||
  !v2StableReplay ||
  successfulPairs !== PAIRS ||
  wallV1.length !== PAIRS ||
  wallBoth.length !== PAIRS
) {
  throw new Error("measurement verification failed");
}

const report = {
  label: "synthetic",
  synthetic: true,
  warmup: WARMUP,
  pairs: PAIRS,
  successfulPairs,
  n: PAIRS,
  errors: PAIRS - successfulPairs,
  timeouts: null,
  sourceDigest: sourceDigest(),
  v1Invariant,
  v2StableReplay,
  cpuMs: {
    v1: round(cpuV1Micros / 1000),
    v1PlusV2: round(cpuBothMicros / 1000),
  },
  cpuMicros: {
    v1: wallSummary(cpuV1),
    v1PlusV2: wallSummary(cpuBoth),
  },
  wallMs: {
    v1: wallSummary(wallV1),
    v1PlusV2: wallSummary(wallBoth),
  },
  wallSampleCounts: {
    v1: wallV1.length,
    v1PlusV2: wallBoth.length,
    combined: wallV1.length + wallBoth.length,
  },
  heapBytes: {
    before: heapBefore,
    after: heapAfter,
  },
  heapDeltaBytes: {
    v1: wallSummary(heapV1),
    v1PlusV2: wallSummary(heapBoth),
  },
  packetBytes: {
    v1: v1PacketBytes,
    v2: v2PacketBytes,
    combined: combinedPacketBytes,
  },
};

console.log(JSON.stringify(report));
