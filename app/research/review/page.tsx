"use client";

import { useVisit } from "../visit";
import { useEffect, useState } from "react";
import type { RiskAssessment } from "@/lib/risk/types";
import type { StudyTaskId } from "@/lib/study/contracts";

const states = {
  low_risk: "Low risk",
  needs_verification: "Needs verification",
  insufficient_evidence: "Insufficient evidence",
};
const tasks = { catalog_search: "Catalog", synthetic_form: "Form", sample_vote: "Sample vote" };
const reasons = {
  low_score: "Low score",
  elevated_score: "Elevated score",
  ambiguous_score: "Ambiguous range",
  missing_browser_evidence: "Missing browser evidence",
  missing_server_evidence: "Missing server evidence",
  too_few_signals: "Too few signals",
  invalid_evidence: "Invalid evidence",
  model_unavailable: "No evaluator",
};
type Entry = { assessment: RiskAssessment; taskId: StudyTaskId; committedAtMs: number | null };
const signals = (list: RiskAssessment["usedSignals"]) =>
  list
    .map((s) => (s === "task_complete" ? "Task duration" : s === "server_requests" ? "Server requests" : s))
    .join(", ") || "None";

export default function Review() {
  const visit = useVisit();
  const [filter, setFilter] = useState("");
  const [rows, setRows] = useState<Entry[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    setRows(undefined);
    setError(false);
    fetch("/api/research/decisions?state=" + filter, {
      signal: ctrl.signal,
      cache: "no-store",
      headers: visit.current ? { "X-Study-Visit": visit.current } : {},
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (ctrl.signal.aborted) return;
        visit.current = data.studySessionId;
        setRows(data.items);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      });
    return () => ctrl.abort();
  }, [filter, visit]);
  return (
    <article>
      <span className="label">Current visit</span>
      <h1>Decision record</h1>
      <p>The score summarizes automation risk. It does not prove identity. Extra verification does not change the initial decision.</p>
      <label>
        Decision filter
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All decisions</option>
          {Object.entries(states).map(([value, title]) => (
            <option key={value} value={value}>
              {title}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <p role="alert">The record could not be opened. Check the local review permission and session expiry.</p>
      ) : !rows ? (
        <p role="status">Loading…</p>
      ) : !rows.length ? (
        <p>No records with this filter.</p>
      ) : (
        rows.map(({ assessment: a, taskId, committedAtMs }) => (
          <details key={a.assessmentId}>
            <summary>
              {tasks[taskId]} · {states[a.state]} · {new Date(a.assessedAtMs).toLocaleTimeString("en-US")}
            </summary>
            <dl>
              <dt>Operation</dt>
              <dd>{a.operationId}</dd>
              <dt>Decision</dt>
              <dd>{a.assessmentId}</dd>
              <dt>Reasons</dt>
              <dd>{a.reasonCodes.map((code) => reasons[code]).join(", ")}</dd>
              <dt>Risk score</dt>
              <dd>{a.automationScore?.toFixed(3) ?? "Not calculated"}</dd>
              <dt>Used</dt>
              <dd>{signals(a.usedSignals)}</dd>
              <dt>Missing</dt>
              <dd>{signals(a.missingSignals)}</dd>
              <dt>Features / model / policy</dt>
              <dd>
                {[a.featureVersion, a.modelVersion, a.policyVersion].map((v) => v ?? "None").join(" / ")}
              </dd>
              {taskId === "sample_vote" && (
                <>
                  <dt>Vote</dt>
                  <dd>{committedAtMs ? "Recorded" : "Not recorded"}</dd>
                </>
              )}
            </dl>
          </details>
        ))
      )}
      <footer className="mt-6">
        <button className="plain" onClick={() => history.back()}>
          Go back
        </button>
        {rows && (
          <button
            disabled={error}
            onClick={async () => {
              try {
                if (!visit.current) throw new Error();
                const res = await fetch("/api/research/sessions", {
                  method: "DELETE",
                  headers: { "X-Study-Visit": visit.current },
                });
                if (!res.ok) throw new Error();
                location.replace("/research");
              } catch {
                setError(true);
              }
            }}
          >
            Withdraw consent and delete
          </button>
        )}
      </footer>
    </article>
  );
}
