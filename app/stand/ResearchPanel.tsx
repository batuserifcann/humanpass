"use client";

import { useState, type FormEvent } from "react";
import css from "./stand.module.css";

export type ResearchVisit = { token: string; code: string; raw: boolean };

export async function standRequest(payload: object) {
  const response = await fetch("/api/stand-record", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Kayıt işlemi tamamlanamadı.");
  return data;
}

export default function ResearchPanel({ noticeVersion, start, close }: {
  noticeVersion: string;
  start: (visit: ResearchVisit) => void;
  close: () => void;
}) {
  const [written, setWritten] = useState(false);
  const [summary, setSummary] = useState(false);
  const [raw, setRaw] = useState(false);
  const [pin, setPin] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [permit, setPermit] = useState<ResearchVisit>();

  async function authorize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !written || !summary) return;
    setPending(true);
    setError("");
    try {
      const { code, token } = await standRequest({ action: "authorize", pin, written, summary, raw });
      setPermit({ code, token, raw });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Oturum açılamadı.");
    } finally {
      setPin("");
      setPending(false);
    }
  }

  if (permit) {
    return (
      <div className={css.researchPanel}>
        <h2>Oturum kodu</h2>
        <p><strong>{permit.code}</strong></p>
        <p>Görevli bu kodu imzalı onam belgesine yazar. Form ayrı dosyada saklanır.</p>
        <p>{permit.raw ? "Görev özetleri ve isteğe bağlı ham fare kaydı." : "Yalnız görev özetleri."}</p>
        <div className={css.researchButtons}>
          <button type="button" className={css.button} onClick={() => start(permit)}>Kodu forma yazdım, başlat</button>
          <button type="button" className={css.secondary} onClick={() => {
            void standRequest({ action: "cancel", token: permit.token }).catch(() => undefined);
            close();
          }}>Vazgeç</button>
        </div>
      </div>
    );
  }

  return (
    <form className={css.researchPanel} onSubmit={authorize} autoComplete="off">
      <h2>Görevli onayı</h2>
      <p>Önce katılımcıya basılı aydınlatma metnini verin, ardından imzalı onam ve açık rıza tercihlerini kontrol edin. Metin sürümü {noticeVersion}.</p>
      <label><input type="checkbox" checked={written} onChange={(event) => setWritten(event.target.checked)} /> İmzalı gönüllü onamı aldım ve 18 yaş beyanını kontrol ettim.</label>
      <label><input type="checkbox" checked={summary} onChange={(event) => setSummary(event.target.checked)} /> Görev özetleri için yazılı açık rıza verildi.</label>
      <label><input type="checkbox" checked={raw} onChange={(event) => setRaw(event.target.checked)} /> Ham fare kaydı için ayrıca yazılı açık rıza verildi.</label>
      <label>Görevli kodu
        <input type="password" inputMode="numeric" pattern="[0-9]{8}" autoComplete="off" value={pin}
          onChange={(event) => setPin(event.target.value)} maxLength={8} required />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className={css.researchButtons}>
        <button type="submit" disabled={!written || !summary || pending} className={css.button}>Oturum kodu oluştur</button>
        <button type="button" disabled={pending} className={css.secondary} onClick={close}>Vazgeç</button>
      </div>
    </form>
  );
}
