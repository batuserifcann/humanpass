import { summarizeOperation } from "@/lib/study/server-features";
import { validMeasurement, type Measurement } from "@/lib/study/measurement-contract";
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
const packet = JSON.stringify(m);
const v1 = () => summarizeOperation(visit, "op-002", 4);
const both = () => {
  v1();
  const parsed: unknown = JSON.parse(packet);
  if (!validMeasurement(parsed)) throw new Error("invalid V2 packet");
  summarize(parsed);
};
const time = (fn: () => void) => {
  const t = performance.now();
  fn();
  return performance.now() - t;
};
const pct = (xs: number[], q: number) =>
  [...xs].sort((a, b) => a - b).reduce((acc, v, i, s) => (i + 1 === Math.ceil(q * s.length) ? v : acc), 0);
const v1Times: number[] = [];
const bothTimes: number[] = [];
const deltas: number[] = [];
for (let i = 0; i < 120; i++) {
  let v1Ms = 0;
  let bothMs = 0;
  if (i % 2 === 0) {
    bothMs = time(both);
    v1Ms = time(v1);
  } else {
    v1Ms = time(v1);
    bothMs = time(both);
  }
  if (i >= 20) {
    v1Times.push(v1Ms);
    bothTimes.push(bothMs);
    deltas.push(bothMs - v1Ms);
  }
}
const stats = (xs: number[]) => ({ p50: pct(xs, 0.5), p95: pct(xs, 0.95) });
console.log(
  JSON.stringify({
    versions: { node: process.version, v8: process.versions.v8, measurement: [1, 2] },
    repeatCounts: { total: 120, warmup: 20, measured: deltas.length },
    conditions: { v1: stats(v1Times), "v1+v2": stats(bothTimes) },
    pairedDeltas: stats(deltas),
    p50: pct(deltas, 0.5),
    p95: pct(deltas, 0.95),
    unit: "ms",
    node: process.version,
    bytes: Buffer.byteLength(packet),
    extraV2Packets: 1,
    note: "synthetic CPU only",
  })
);
