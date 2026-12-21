import { FEATURE_VERSION, type Evidence } from "@/lib/risk/types";
import { inspectVisit, type Visit } from "@/research/pilot-integrity";
import { browserFeatures } from "./browser-features";

// The offline export uses the same inclusive server cutoff as the persisted decision.
export function summarizeOperation(visit: Visit, operationId: string, cutoff: number) {
  const rows = visit.observations.filter((r) => r.operationId === operationId && r.serverSeq <= cutoff);
  const byId = new Map(visit.batches.map((b) => [b.batchId, b]));
  const events = rows.flatMap((r) =>
    r.request === "event_batch" && r.outcome === "accepted" ? byId.get(r.batchId)?.events ?? [] : []
  );
  const browser = browserFeatures(events);
  const first = rows[0],
    last = rows.at(-1);
  const server = {
    requestCount: rows.length || null,
    duplicateCount: first ? rows.filter((r) => r.outcome === "duplicate").length : null,
    failedCount: first ? rows.filter((r) => r.outcome === "failed").length : null,
    meanGapMs: last && rows.length > 1 ? (last.receivedAtMs - first.receivedAtMs) / (rows.length - 1) : null,
  };
  const { requestCount, duplicateCount, failedCount } = server;
  const evidence: Evidence = {
    featureVersion: FEATURE_VERSION,
    lastReceivedAtMs: last?.receivedAtMs ?? null,
    integrity: inspectVisit(visit).ordered ? "ok" : "invalid",
    evidenceWindow: {
      serverSeq: last ? { first: first.serverSeq, last: last.serverSeq } : null,
      browserSeq: events.length ? { first: events[0].seq, last: events.at(-1)!.seq } : null,
    },
    features: { durationMs: browser.durationMs, requestCount, duplicateCount, failedCount },
  };
  return { evidence, browser, server };
}
