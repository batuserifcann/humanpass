"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { HybridAnomalyResult } from "@/lib/risk/adserp-anomaly";
import {
  extractActionWindowFeatures,
  KinematicsCollector,
  type KinematicFeatures,
  type RawKinematicEvent,
} from "@/lib/study/kinematics-collector";

type PresetKey = "qwen" | "pointer" | "keyboard" | "linear60" | "bezier60";

function buildPresetFeatures(kind: PresetKey): KinematicFeatures {
  const diag = Math.hypot(1280, 800);
  const targets: [number, number][] = [
    [420, 310],
    [580, 310],
    [490, 440],
  ];
  const ev: RawKinematicEvent[] = [];

  if (kind === "keyboard") {
    ev.push({ t: 1000, x: 0, y: 0, type: "click" });
  } else if (kind === "pointer") {
    let t = 1000;
    for (const [x, y] of targets) {
      ev.push({ t, x, y, type: "mousemove" }, { t, x, y, type: "mousedown" }, { t: t + 1, x, y, type: "mouseup" });
      t += 110;
    }
  } else if (kind === "qwen") {
    let t = 1800;
    const llmGaps = [790, 855, 823];
    targets.forEach(([x, y], idx) => {
      t += llmGaps[idx];
      ev.push({ t, x, y, type: "mousemove" }, { t, x, y, type: "mousedown" }, { t: t + 1, x, y, type: "mouseup" });
    });
  } else if (kind === "linear60") {
    let t = 1000;
    let [sx, sy] = [100, 100];
    for (const [tx, ty] of targets) {
      for (let k = 1; k <= 25; k++) {
        const a = k / 25;
        ev.push({ t, x: sx + a * (tx - sx), y: sy + a * (ty - sy), type: "mousemove" });
        t += 16;
      }
      ev.push({ t, x: tx, y: ty, type: "mousedown" }, { t: t + 2, x: tx, y: ty, type: "mouseup" });
      [sx, sy] = [tx, ty];
      t += 200;
    }
  } else if (kind === "bezier60") {
    let t = 1000;
    let [sx, sy] = [100, 100];
    for (const [tx, ty] of targets) {
      const [cx, cy] = [(sx + tx) / 2 + 90, (sy + ty) / 2 - 70];
      for (let k = 1; k <= 30; k++) {
        const u = k / 30;
        const bx = (1 - u) ** 2 * sx + 2 * (1 - u) * u * cx + u ** 2 * tx;
        const by = (1 - u) ** 2 * sy + 2 * (1 - u) * u * cy + u ** 2 * ty;
        ev.push({ t, x: bx, y: by, type: "mousemove" });
        t += 16;
      }
      ev.push({ t, x: tx, y: ty, type: "mousedown" }, { t: t + 100, x: tx, y: ty, type: "mouseup" });
      [sx, sy] = [tx, ty];
      t += 250;
    }
  }
  return extractActionWindowFeatures(ev, diag);
}

export default function AnomalyLabPage() {
  const collector = useRef<KinematicsCollector | null>(null);
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const [sourceLabel, setSourceLabel] = useState<string>("");
  const [result, setResult] = useState<HybridAnomalyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const c = new KinematicsCollector();
    collector.current = c;
    c.start(window);
    return () => c.stop();
  }, []);

  async function submitFeatures(features: KinematicFeatures, label: string) {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/research/anomaly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ features }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Ölçüm başarısız.");
      setSourceLabel(label);
      setResult(data.assessment);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Bağlantı hatası.");
    } finally {
      setBusy(false);
    }
  }

  function startHumanCapture() {
    collector.current?.stop();
    const c = new KinematicsCollector();
    collector.current = c;
    c.start(window);
    setStage(1);
    setResult(null);
  }

  async function finishHumanCapture() {
    if (!collector.current) return;
    const features = collector.current.finish();
    setStage(2);
    await submitFeatures(features, "Canlı Kullanıcı (Senin Fare Hareketin)");
    const c = new KinematicsCollector();
    collector.current = c;
    c.start(window);
  }

  return (
    <article aria-busy={busy}>
      <span className="label">AdSERP Hibrit Anomali Motoru · 47 İnsan Referansı</span>
      <h1>Davranışsal Yüzdelik Risk Laboratuvarı</h1>
      <p>
        Bu ekran yalnızca tarayıcıda hesaplanan 8 boyutsuz fiziksel özelliği sunucuya gönderir; ham{" "}
        <code>(x, y)</code> koordinatları kaydedilmez. Skor, AdSERP gerçek insan dağılımına göre{" "}
        <strong>%0 – %100 aykırılık yüzdesini</strong> gösterir.
      </p>

      <div className="split">
        <div>
          <strong>1. Kendi gerçek fare hareketini ölç</strong>
          <p>Önce sol hedefe, ardından sağdaki ikinci hedefe doğal biçimde fareyle git ve tıkla.</p>
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", marginTop: "0.75rem" }}>
            <button type="button" disabled={busy} onClick={startHumanCapture}>
              {stage === 1 ? "✓ 1. Hedef alındı" : "1. Hedefe Tıkla (Başlat)"}
            </button>
            <button type="button" disabled={busy || stage !== 1} onClick={finishHumanCapture}>
              2. Hedefe Tıkla ve Yüzdemi Hesapla
            </button>
          </div>
        </div>

        <aside>
          <strong>2. Otomasyon ve AI Ajanı Simülasyonları</strong>
          <p>Aynı modelin botlara ve Qwen2.5:7b ajanına verdiği yüzdelik skoru tek tıkla karşılaştır:</p>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginTop: "0.5rem" }}>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => submitFeatures(buildPresetFeatures("qwen"), "Qwen2.5:7b Yerel AI Ajanı (8d27d3f)")}
            >
              → Qwen2.5:7b AI Ajanını Test Et
            </button>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => submitFeatures(buildPresetFeatures("pointer"), "HumanPass Pointer / Semantic Botu")}
            >
              → Pointer / Semantic Botu Test Et
            </button>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => submitFeatures(buildPresetFeatures("keyboard"), "HumanPass Keyboard Botu (Sıfır Fare)")}
            >
              → Keyboard Botunu Test Et
            </button>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => submitFeatures(buildPresetFeatures("linear60"), "60Hz Sabit Hızlı Düz Çizgi Botu")}
            >
              → 60Hz Düz Çizgi Botunu Test Et
            </button>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() =>
                submitFeatures(buildPresetFeatures("bezier60"), "60Hz Pürüzsüz Bezier + 100ms Sahte Basılı Tutma Botu")
              }
            >
              → 60Hz Kurnaz Bezier Botunu Test Et
            </button>
          </div>
        </aside>
      </div>

      {err && <p role="alert">{err}</p>}

      {result && result.state !== "insufficient_evidence" && (
        <section style={{ marginTop: "1.5rem", borderTop: "1px solid currentColor", paddingTop: "1rem" }}>
          <span className="label">{sourceLabel}</span>
          <h2>
            Aykırılık Yüzdesi: %{result.riskPercentile.toFixed(1)} ·{" "}
            {result.state === "low_risk"
              ? "Düşük Risk (İnsan Sınırları İçinde — Doğrudan Geçer)"
              : result.reasonCode === "elevated_score"
                ? "Yüksek Otomasyon Riski (Step-Up Zorunlu)"
                : "Şüpheli Bölge (Step-Up Doğrulama İstenir)"}
          </h2>
          <p>
            Hibrit Skor: <code>{result.hybridScore.toFixed(3)}</code> (Mahalanobis:{" "}
            <code>{result.mahalanobisBranchScore.toFixed(2)}</code> · Isolation Forest:{" "}
            <code>{result.isolationForestBranchScore.toFixed(2)}</code> · Normalize Otomasyon Skoru:{" "}
            <code>{result.automationScore.toFixed(3)}</code>)
          </p>

          <h3>En Belirleyici 3 Fiziksel Sinyal</h3>
          <ul>
            {result.topExplanations.map((item) => (
              <li key={item.feature}>
                <strong>{item.labelTR}</strong> (<code>{item.observed}</code> vs insan ortancası{" "}
                <code>{item.humanMedian}</code>, sapma: <code>{item.zScore}σ</code>): {item.summaryTR}
              </li>
            ))}
          </ul>

          <details style={{ marginTop: "1rem" }}>
            <summary>8 Biyomekanik Özelliğin Tam Karşılaştırması (AdSERP 37 İnsan Referansı)</summary>
            <dl>
              {result.allFeatures.map((f) => (
                <div key={f.feature} style={{ marginBottom: "0.5rem" }}>
                  <dt>
                    {f.labelTR} (<code>{f.feature}</code>)
                  </dt>
                  <dd>
                    Ölçülen: <strong>{f.observed}</strong> · İnsan IQR: [{f.humanQ25}, {f.humanQ75}] (Ortanca:{" "}
                    {f.humanMedian}) · Z-Skoru: <code>{f.zScore}σ</code>
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        </section>
      )}

      <footer style={{ marginTop: "1.5rem" }}>
        <Link href="/research">← Standart 3 görevli prova ekranına dön</Link>
      </footer>
    </article>
  );
}
