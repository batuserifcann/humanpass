"use client";

import { useState, type FormEvent } from "react";
import ParticipantDocuments from "./ParticipantDocuments";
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
  if (!response.ok) throw new Error(data.error || "The request could not be completed.");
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
      setError(cause instanceof Error ? cause.message : "The session could not be started.");
    } finally {
      setPin("");
      setPending(false);
    }
  }

  if (permit) {
    return (
      <div className={css.researchPanel}>
        <h2>Session code</h2>
        <p><strong>{permit.code}</strong></p>
        <p>Write this code on the signed consent form. Store the form separately.</p>
        <p>{permit.raw ? "Task summaries and optional raw mouse data." : "Task summaries only."}</p>
        <div className={css.researchButtons}>
          <button type="button" className={css.button} onClick={() => start(permit)}>Code written on form. Start session</button>
          <button type="button" className={css.secondary} onClick={() => {
            void standRequest({ action: "cancel", token: permit.token }).catch(() => undefined);
            close();
          }}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <form className={css.researchPanel} onSubmit={authorize} autoComplete="off">
      <h2>Staff authorization</h2>
      <ParticipantDocuments noticeVersion={noticeVersion} />
      <p>Staff must check the signed participation form and written consent choices before continuing.</p>
      <label><input type="checkbox" checked={written} onChange={(event) => setWritten(event.target.checked)} /> I received the signed participation form and checked that the participant declared they are 18 or older.</label>
      <label><input type="checkbox" checked={summary} onChange={(event) => setSummary(event.target.checked)} /> The participant gave separate written consent for task summaries.</label>
      <label><input type="checkbox" checked={raw} onChange={(event) => setRaw(event.target.checked)} /> The participant also gave separate written consent for raw mouse data.</label>
      <label>Staff code
        <input type="password" inputMode="numeric" pattern="[0-9]{8}" autoComplete="off" value={pin}
          onChange={(event) => setPin(event.target.value)} maxLength={8} required aria-describedby="staff-code-help" />
      </label>
      <p id="staff-code-help" className={css.staffCodeHelp}>Enter the eight-digit “Görevli kodu” shown in Terminal when you start the stand. The participant’s session code appears after authorization.</p>
      {error && <p role="alert">{error}</p>}
      <div className={css.researchButtons}>
        <button type="submit" disabled={!written || !summary || pending} className={css.button}>Generate session code</button>
        <button type="button" disabled={pending} className={css.secondary} onClick={close}>Cancel</button>
      </div>
    </form>
  );
}
