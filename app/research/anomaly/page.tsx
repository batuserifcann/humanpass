"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { HybridAnomalyResult } from "@/lib/risk/adserp-anomaly";
import {
  extractKinematicSnapshot,
  KinematicsCollector,
  type KinematicFeatures,
  type ModalitySummary,
  type RawKinematicEvent,
} from "@/lib/study/kinematics-collector";

type PresetKey = "qwen" | "pointer" | "keyboard" | "touch" | "linear60" | "bezier60";

function buildPresetSnapshot(kind: PresetKey): { features: KinematicFeatures; modality: ModalitySummary } {
  const diag = Math.hypot(1280, 800);
  const targets: [number, number][] = [
    [420, 310],
    [580, 310],
    [490, 440],
  ];
  const ev: RawKinematicEvent[] = [];

  if (kind === "keyboard") {
    ev.push({ t: 900, x: 0, y: 0, type: "keydown" }, { t: 1000, x: 0, y: 0, type: "click", detail: 0 });
  } else if (kind === "touch") {
    ev.push(
      { t: 1000, x: 420, y: 310, type: "mousedown", pointerType: "touch" },
      { t: 1085, x: 420, y: 310, type: "mouseup", pointerType: "touch" }
    );
  } else if (kind === "pointer") {
    let t = 1000;
    for (const [x, y] of targets) {
      ev.push(
        { t, x, y, type: "mousemove", pointerType: "mouse" },
        { t, x, y, type: "mousedown", pointerType: "mouse" },
        { t: t + 1, x, y, type: "mouseup", pointerType: "mouse" }
      );
      t += 110;
    }
  } else if (kind === "qwen") {
    let t = 1800;
    const llmGaps = [790, 855, 823];
    targets.forEach(([x, y], idx) => {
      t += llmGaps[idx];
      ev.push(
        { t, x, y, type: "mousemove", pointerType: "mouse" },
        { t, x, y, type: "mousedown", pointerType: "mouse" },
        { t: t + 1, x, y, type: "mouseup", pointerType: "mouse" }
      );
    });
  } else if (kind === "linear60") {
    let t = 1000;
    let [sx, sy] = [100, 100];
    for (const [tx, ty] of targets) {
      for (let k = 1; k <= 25; k++) {
        const a = k / 25;
        ev.push({ t, x: sx + a * (tx - sx), y: sy + a * (ty - sy), type: "mousemove", pointerType: "mouse" });
        t += 16;
      }
      ev.push(
        { t, x: tx, y: ty, type: "mousedown", pointerType: "mouse" },
        { t: t + 2, x: tx, y: ty, type: "mouseup", pointerType: "mouse" }
      );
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
        ev.push({ t, x: bx, y: by, type: "mousemove", pointerType: "mouse" });
        t += 16;
      }
      ev.push(
        { t, x: tx, y: ty, type: "mousedown", pointerType: "mouse" },
        { t: t + 100, x: tx, y: ty, type: "mouseup", pointerType: "mouse" }
      );
      [sx, sy] = [tx, ty];
      t += 250;
    }
  }
  return extractKinematicSnapshot(ev, diag);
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

  async function submitSnapshot(
    snapshot: { features: KinematicFeatures; modality: ModalitySummary },
    label: string
  ) {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/research/anomaly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(snapshot),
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
    const snapshot = collector.current.finishWithModality();
    setStage(2);
    await submitSnapshot(snapshot, "Canlı Kullanıcı (Gerçek Giriş Hareketi)");
    const c = new KinematicsCollector();
    collector.current = c;
    c.start(window);
  }

  return (
    <article aria-busy={busy}>
      <span className="label">AdSERP Hibrit Anomali Motoru · Nested LOPO-CV · 256 Ağaç</span>
      <h1>Davranışsal Yüzdelik Risk Laboratuvarı</h1>
      <p>
        Bu ekran yalnızca tarayıcıda hesaplanan 8 boyutsuz fiziksel özelliği ve giriş modalitesini sunucuya
        gönderir; ham <code>(x, y)</code> koordinatları kaydedilmez. Dokunmatik ve saf klavye erişilebilirlik
        oturumları yanlış alarm üretmemek için V2 sinyallerine devredilir.
      </p>

      <div className="split">
        <div>
          <strong>1. Kendi gerçek hareketini ölç</strong>
          <p>Önce sol hedefe, ardından sağdaki ikinci hedefe doğal biçimde git ve tıkla.</p>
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
          <strong>2. Otomasyon, AI Ajanı ve Modalite Simülasyonları</strong>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginTop: "0.5rem" }}>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => submitSnapshot(buildPresetSnapshot("qwen"), "Sentetik Temsil: Qwen2.5:7b AI Ajanı")}
            >
              → Qwen2.5:7b AI Ajanı Temsilini Test Et
            </button>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => submitSnapshot(buildPresetSnapshot("pointer"), "HumanPass Pointer / Semantic Botu")}
            >
              → Pointer / Semantic Botu Test Et
            </button>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => submitSnapshot(buildPresetSnapshot("linear60"), "Sentetik Stres: 60Hz Düz Çizgi Botu")}
            >
              → 60Hz Düz Çizgi Botunu Test Et
            </button>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() =>
                submitSnapshot(buildPresetSnapshot("bezier60"), "Sentetik Stres: 60Hz Bezier + 100ms Basılı Tutma")
              }
            >
              → 60Hz Kurnaz Bezier Botunu Test Et
            </button>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() =>
                submitSnapshot(buildPresetSnapshot("keyboard"), "Erişilebilirlik / Saf Klavye (Modalite Devri)")
              }
            >
              → Saf Klavye Modalite Devrini Test Et
            </button>
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => submitSnapshot(buildPresetSnapshot("touch"), "Mobil Dokunmatik Ekran (Modalite Devri)")}
            >
              → Mobil Dokunmatik Modalite Devrini Test Et
            </button>
          </div>
        </aside>
      </div>

      {err && <p role="alert">{err}</p>}

      {result && result.state === "insufficient_evidence" && (
        <section style={{ marginTop: "1.5rem", borderTop: "1px solid currentColor", paddingTop: "1rem" }}>
          <span className="label">{sourceLabel}</span>
          <h2>
            Karar: Yetersiz Fare Kanıtı ({result.reasonCode}) · Modalite: {result.modality ?? "bilinmiyor"}
          </h2>
          <p>
            Bu etkileşimde fare tıklama modalitesi bulunmadığından fare modeli yanlış pozitif (false positive)
            üretmez; değerlendirmeyi HumanPass V2 klavye ritmi / dokunmatik / kaydırma sinyallerine veya step-up
            doğrulamaya devreder.
          </p>
        </section>
      )}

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
            <summary>8 Biyomekanik Özelliğin Tam Karşılaştırması (AdSERP 47 İnsan Referansı)</summary>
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
