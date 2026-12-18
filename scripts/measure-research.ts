import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { cpus, tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { POST } from "@/app/api/research/assess/route";
import { FEATURE_NAMES } from "@/lib/risk/types";
import { cookie, createFixture, evidence, testPolicy } from "@/tests/fixtures/research-db";

// Only the in-process route, including its SQLite connection and response body.
// No live database, HTTP transport, event collector or production model.
const warmup = 20;
const samples = 100;
const logistic = JSON.stringify({
  ...JSON.parse(testPolicy), mode: "logistic",
  model: {
    featureNames: FEATURE_NAMES, featureVersion: "study-v1", version: "synthetic",
    mean: [500, 2, 0, 0], scale: [125, 2, 1, 1], weights: [-0.3, 0.2, 0.1, 0.6], intercept: 0.4,
  },
});
const scenarios = [
  { name: "rules", policy: testPolicy, duration: 2500, state: "low_risk", model: "rules-v1" },
  { name: "logistic", policy: logistic, duration: 2500, state: "low_risk", model: "synthetic" },
  { name: "missing", policy: testPolicy, duration: null, state: "insufficient_evidence", model: null },
];

function stats(values: number[]) {
  assert.equal(values.length, samples);
  const sorted = [...values].sort((a, b) => a - b);
  const quantile = (p: number) => Number(sorted[Math.ceil(p * samples) - 1].toFixed(3));
  return { p50Ms: quantile(0.5), p95Ms: quantile(0.95) };
}

async function measure(operationId: string, scenario: typeof scenarios[number]) {
  const request = new Request("http://localhost/api/research/assess", {
    method: "POST", headers: { cookie: "hp_study=" + cookie, "content-type": "application/json" },
    body: JSON.stringify({ operationId, optionId: "a" }),
  });
  const start = performance.now();
  const response = await POST(request);
  const { assessment } = await response.json();
  const ms = performance.now() - start;
  assert.equal(response.status, 200);
  assert.equal(assessment.operationId, operationId);
  assert.equal(assessment.state, scenario.state);
  assert.equal(assessment.modelVersion, scenario.model);
  if (scenario.model === null) assert.equal(assessment.automationScore, null);
  return { ms, id: assessment.assessmentId };
}

async function main() {
  const dir = mkdtempSync(join(tmpdir(), "hp-latency-"));
  const file = join(dir, "synthetic.sqlite");
  process.env.HUMANPASS_STUDY_DB = file;
  try {
    const db = createFixture(file);
    const timings = scenarios.map(() => ({ fresh: [] as number[], retry: [] as number[] }));
    try {
      const insert = db.prepare("INSERT INTO study_operation_evidence_v1 VALUES ('session-001', ?, 'sample_vote', 1, 1, ?)");
      for (let i = 0; i < samples + warmup; i++) {
        for (let j = 0; j < scenarios.length; j++) {
          const index = (i + j) % scenarios.length;
          const scenario = scenarios[index];
          const operationId = scenario.name + "-" + i;
          insert.run(operationId, JSON.stringify(evidence(scenario.duration)));
          process.env.HUMANPASS_RISK_POLICY = scenario.policy;
          const fresh = await measure(operationId, scenario);
          const retry = await measure(operationId, scenario);
          assert.equal(retry.id, fresh.id);
          if (i >= warmup) {
            timings[index].fresh.push(fresh.ms);
            timings[index].retry.push(retry.ms);
          }
        }
      }
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM study_decisions_v1").get()?.n,
        (samples + warmup) * scenarios.length);
    } finally {
      db.close();
    }
    console.log(JSON.stringify({
      synthetic: true, scope: "POST assess + SQLite, no network", node: process.version,
      platform: process.platform, arch: process.arch, cpu: cpus()[0]?.model, ramGiB: totalmem() / 2 ** 30,
      concurrency: 1, warmup, samples,
      results: scenarios.map(({ name }, i) => ({
        name, first: stats(timings[i].fresh), retry: stats(timings[i].retry),
      })),
    }, null, 2));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
void main();
