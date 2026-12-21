"use client";

import { useVisit } from "../visit";
import { useEffect, useState } from "react";
import type { RiskAssessment } from "@/lib/risk/types";
import type { StudyTaskId } from "@/lib/study/contracts";

const states = {
  low_risk: "Düşük risk",
  needs_verification: "Ek doğrulama",
  insufficient_evidence: "Yetersiz kanıt",
};
const tasks = { catalog_search: "Katalog", synthetic_form: "Form", sample_vote: "Örnek oy" };
const reasons = {
  low_score: "Düşük skor",
  elevated_score: "Yüksek skor",
  ambiguous_score: "Kararsızlık aralığı",
  missing_browser_evidence: "Tarayıcı verisi eksik",
  missing_server_evidence: "Sunucu verisi eksik",
  too_few_signals: "Sinyal sayısı az",
  invalid_evidence: "Kanıt geçersiz",
  model_unavailable: "Değerlendirici yok",
};
type Entry = { assessment: RiskAssessment; taskId: StudyTaskId; committedAtMs: number | null };
const signals = (list: RiskAssessment["usedSignals"]) =>
  list
    .map((s) => (s === "task_complete" ? "Görev süresi" : s === "server_requests" ? "Sunucu istekleri" : s))
    .join(", ") || "Yok";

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
      <span className="label">Geçerli ziyaret</span>
      <h1>Karar kaydı</h1>
      <p>Skor otomasyon riskini özetler. Kimliği kanıtlamaz. Ek doğrulama ilk kararı değiştirmez.</p>
      <label>
        Karar filtresi
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Tüm kararlar</option>
          {Object.entries(states).map(([value, title]) => (
            <option key={value} value={value}>
              {title}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <p role="alert">Kayıt açılamadı. Yerel inceleme iznini ve oturum süresini kontrol et.</p>
      ) : !rows ? (
        <p role="status">Yükleniyor…</p>
      ) : !rows.length ? (
        <p>Bu filtreyle kayıt yok.</p>
      ) : (
        rows.map(({ assessment: a, taskId, committedAtMs }) => (
          <details key={a.assessmentId}>
            <summary>
              {tasks[taskId]} · {states[a.state]} · {new Date(a.assessedAtMs).toLocaleTimeString("tr-TR")}
            </summary>
            <dl>
              <dt>İşlem</dt>
              <dd>{a.operationId}</dd>
              <dt>Karar</dt>
              <dd>{a.assessmentId}</dd>
              <dt>Gerekçe</dt>
              <dd>{a.reasonCodes.map((code) => reasons[code]).join(", ")}</dd>
              <dt>Risk skoru</dt>
              <dd>{a.automationScore?.toFixed(3) ?? "Hesaplanamadı"}</dd>
              <dt>Kullanılan</dt>
              <dd>{signals(a.usedSignals)}</dd>
              <dt>Eksik</dt>
              <dd>{signals(a.missingSignals)}</dd>
              <dt>Özellik / model / politika</dt>
              <dd>
                {[a.featureVersion, a.modelVersion, a.policyVersion].map((v) => v ?? "Yok").join(" / ")}
              </dd>
              {taskId === "sample_vote" && (
                <>
                  <dt>Oy</dt>
                  <dd>{committedAtMs ? "Kaydedildi" : "Kayıt yok"}</dd>
                </>
              )}
            </dl>
          </details>
        ))
      )}
      <footer className="mt-6">
        <button className="plain" onClick={() => history.back()}>
          Geri dön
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
            İzni geri çek ve sil
          </button>
        )}
      </footer>
    </article>
  );
}
