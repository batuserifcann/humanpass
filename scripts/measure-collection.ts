import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { cpus, tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { POST as consent } from "@/app/api/research/sessions/route";
import { POST as start } from "@/app/api/research/tasks/route";
import { POST as events } from "@/app/api/research/events/route";
import { POST as assess } from "@/app/api/research/assess/route";
import { STUDY_TASKS } from "@/lib/study/contracts";

function request(body: unknown, cookie = "") {
  return new Request("http://localhost/api/research", {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify(body),
  });
}

async function trial(collect: boolean) {
  const visit = await consent(request({ consent: true, version: 1 }));
  assert.equal(visit.status, 201);
  const { studySessionId } = await visit.json();
  const auth = visit.headers.get("set-cookie")!.split(";")[0];
  const task = await start(request({ taskId: STUDY_TASKS[0] }, auth));
  assert.equal(task.status, 200);
  const {
    operation: { operationId },
  } = await task.json();
  const batch = request(
    {
      schemaVersion: 1,
      studySessionId,
      operationId,
      batchId: "sample",
      events: [
        { type: "click", target: "result", seq: 1, elapsedMs: 500 },
        { type: "task_complete", durationMs: 500, seq: 2, elapsedMs: 500 },
      ],
    },
    auth
  );
  const query = request({ operationId }, auth);
  const begin = performance.now();
  if (collect) {
    const receipt = await events(batch);
    assert.equal(receipt.status, 200);
    await receipt.json();
  }
  const cut = performance.now();
  const { assessment } = await (await assess(query)).json();
  const end = performance.now();
  assert.equal(assessment.state, collect ? "needs_verification" : "insufficient_evidence");
  return { decision: end - cut, total: end - begin };
}

function quantiles(x: number[]) {
  const sorted = [...x].sort((a, b) => a - b);
  const at = (p: number) => Number(sorted[Math.ceil(p * x.length) - 1].toFixed(3));
  return { p50: at(0.5), p95: at(0.95) };
}

async function main() {
  const dir = mkdtempSync(join(tmpdir(), "hp-measure-"));
  process.env.HUMANPASS_STUDY_DB = join(dir, "synthetic.sqlite");
  process.env.HUMANPASS_STUDY_PHASE = "rehearsal";
  process.env.HUMANPASS_RISK_POLICY = JSON.stringify({
    version: "rehearsal-v1",
    mode: "rules-v1",
    lowBelow: 0.2,
    verifyAt: 0.5,
  });
  try {
    const on = [],
      off = [],
      delta = [],
      added = [];
    for (let i = -20; i < 100; i++) {
      const first = await trial(i % 2 === 0);
      const second = await trial(i % 2 !== 0);
      if (i < 0) continue;
      const [withBatch, without] = i % 2 === 0 ? [first, second] : [second, first];
      on.push(withBatch.decision);
      off.push(without.decision);
      delta.push(withBatch.decision - without.decision);
      added.push(withBatch.total - without.total);
    }
    console.log(
      JSON.stringify(
        {
          source: "synthetic",
          unit: "ms",
          pairs: on.length,
          concurrency: 1,
          node: process.version,
          platform: process.platform,
          cpu: cpus()[0].model,
          ram: totalmem(),
          decisionOn: quantiles(on),
          decisionOff: quantiles(off),
          pairedDecisionDelta: quantiles(delta),
          pairedDeltaWithReceipt: quantiles(added),
        },
        null,
        2
      )
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
main().catch(() => {
  console.error("Ölçüm tamamlanamadı.");
  process.exitCode = 1;
});
