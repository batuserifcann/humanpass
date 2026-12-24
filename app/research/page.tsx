"use client";

import { useVisit } from "./visit";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Collector } from "@/lib/study/browser-collector";
import { transmit } from "@/lib/study/measurement-transport";
import { STUDY_TASKS, type StudyAssessment } from "@/lib/study/contracts";
import type { ActionRequest } from "@/lib/study/operation";

type Challenge = { left: number; right: number; nonce: string; expiresAtMs: number };
async function api(path: string, body?: unknown, expected?: string, loss?: string) {
  const res = await fetch("/api/research/" + path, {
    method: body ? "POST" : "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...(expected ? { "X-Study-Visit": expected } : {}),
      ...(path === "assess" && loss ? { "x-measurement-loss": loss } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (res.status === 422) return data;
  if (!res.ok || (path === "actions" && res.status !== 201)) {
    if (res.status === 410) throw new Error("Kararın süresi doldu. Yeni bir ziyaret başlatabilirsin.");
    if (res.status === 503)
      throw new Error("Laboratuvar kullanılamıyor. Yerel sunucu ayarlarını kontrol et.");
    throw new Error("İşlem onaylanmadı. Oturumu ve karar kaydını kontrol et.");
  }
  return data;
}

export default function Research() {
  const pinned = useVisit();
  const [step, setStep] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [checked, setChecked] = useState(false);
  const [vote, setVote] = useState(false);
  const [found, setFound] = useState(false);
  const [session, setSession] = useState("");
  const [question, setQuestion] = useState<Challenge>();
  const [remaining, setRemaining] = useState(0);
  const [state, setState] = useState<StudyAssessment["state"]>();
  const root = useRef<HTMLElement>(null);
  const collector = useRef<Collector | null>(null);
  const abort = useRef<AbortController | null>(null);
  const operation = useRef("");
  const action = useRef<ActionRequest | null>(null);
  const locked = useRef(false);
  useEffect(() => () => {
    collector.current?.stop();
    abort.current?.abort();
  }, []);
  useEffect(() => {
    root.current?.querySelector("h1")?.focus();
  }, [step]);
  useEffect(() => {
    if (step !== 3 || !question) return;
    const tick = () => setRemaining(Math.max(0, Math.ceil((question.expiresAtMs - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [step, question]);

  async function run(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      await work();
    } catch (error) {
      collector.current?.stop();
      setStep(5);
      setMessage(
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : "Bağlantı kesildi. Sonuç doğrulanamadı. Karar kaydını kontrol et."
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function start(index: number) {
    const data = await api("tasks", { taskId: STUDY_TASKS[index] });
    operation.current = data.operation.operationId;
    if (!root.current) return;
    setStep(index);
    collector.current!.start(root.current!);
  }
  async function begin() {
    const visit = await api("sessions", { consent: true, version: 1 });
    pinned.current = visit.studySessionId;
    setSession(visit.studySessionId);
    collector.current = new Collector(visit.studySessionId, undefined, visit.measurements === true);
    await start(0);
  }
  async function commit(grant?: string) {
    await api("actions", { ...action.current, grant });
    setStep(4);
  }
  async function finish() {
    for (const batch of collector.current!.finish(operation.current)) await api("events", batch);
    let loss: string | undefined;
    if (collector.current!.lastMeasurement) {
      abort.current = new AbortController();
      const signal = abort.current.signal;
      await transmit(collector.current!.lastMeasurement, signal, (reason) => { loss = reason; });
      collector.current!.lastMeasurement = undefined;
    }
    const payload = { operationId: operation.current, optionId: step === 2 ? ("a" as const) : undefined };
    const { assessment } = await api("assess", payload, undefined, loss);
    if (step < 2) return start(step + 1);
    setState(assessment.state);
    action.current = { ...payload, optionId: "a", assessmentId: assessment.assessmentId };
    if (assessment.state === "low_risk") return commit();
    setQuestion(await api("step-up/start", action.current));
    setStep(3);
  }
  async function stop() {
    collector.current?.stop();
    abort.current?.abort();
    setStep(5);
    if (step === 3 && question && remaining)
      await api("step-up/cancel", { ...action.current, nonce: question.nonce });
  }
  function click(target: "search" | "result" | "submit" | "option" | "vote") {
    collector.current?.record({ type: "click", target });
  }
  const done = step === 4 || step === 5;
  return (
    <>
      <article ref={root} aria-busy={busy}>
        {step >= 0 && step <= 2 && (
          <ol>
            {["Arama", "Form", "Örnek oy"].map((title, i) => (
              <li key={title} aria-current={step === i ? "step" : undefined}>
                0{i + 1} · {title}
              </li>
            ))}
          </ol>
        )}
        {step === -1 && (
          <>
            <div className="split">
              <div>
                <span className="label">Yerel prova · 3 görev</span>
                <h1>Bir ziyaret, üç kısa görev</h1>
                <p>
                  Bir ürün bul, kurmaca bir formu doldur ve örnek bir oy ver. Yalnızca ekrandaki örnek
                  değerleri kullan.
                </p>
              </div>
              <aside>
                <strong>Hangi veriler kaydedilir?</strong>
                <p>
                  Hareket ve kaydırma özetleri, odak, tıklama sırası, tuş aralıkları, görev süreleri ve sunucu
                  istek zamanları.
                </p>
              </aside>
            </div>
            <p>
              Metin, tuş değeri, IP adresi ve kamera görüntüsü kaydedilmez. Kayıtlar bu bilgisayarda tutulur.
              İstediğin an durabilir veya bu ziyaretin verilerini silebilirsin.
            </p>
            <label>
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              En az 18 yaşındayım. Bu yerel provada belirtilen verilerin toplanmasına gönüllü olarak izin
              veriyorum.
            </label>
            <button disabled={!checked || busy} onClick={() => run(begin)}>
              İzin ver ve başla
            </button>
          </>
        )}
        {step === 0 && (
          <>
            <h1 tabIndex={-1}>Ürünü bul</h1>
            <p>
              Katalogda <strong>M42</strong> kodunu ara ve eşleşen defteri seç.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                click("search");
                setFound(true);
              }}
            >
              <label>
                Ürün kodu
                <input
                  autoComplete="off"
                  required
                  pattern="M42"
                  maxLength={3}
                  onChange={() => setFound(false)}
                />
              </label>
              <button disabled={busy}>Ara</button>
            </form>
            {found && (
              <button
                className="plain"
                disabled={busy}
                onClick={() => {
                  click("result");
                  run(finish);
                }}
              >
                M42 · Çizgili defter
              </button>
            )}
          </>
        )}
        {step === 1 && (
          <>
            <h1 tabIndex={-1}>Formu doldur</h1>
            <p>
              Örnek renk olarak <strong>Mavi</strong> yaz ve adet olarak <strong>2</strong> seç.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                click("submit");
                run(finish);
              }}
            >
              <label>
                Renk
                <input autoComplete="off" required pattern="Mavi" maxLength={4} />
              </label>
              <label>
                Adet
                <select required defaultValue="">
                  <option value="">Seç</option>
                  <option value="2">2</option>
                </select>
              </label>
              <button disabled={busy}>Formu gönder</button>
            </form>
          </>
        )}
        {step === 2 && (
          <>
            <h1 tabIndex={-1}>Örnek oy ver</h1>
            <p>
              Deneme anketinde <strong>A · Kütüphane</strong> seçeneğini işaretle.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                click("vote");
                run(finish);
              }}
            >
              <label>
                <input
                  required
                  type="radio"
                  name="poll"
                  onChange={() => {
                    click("option");
                    setVote(true);
                  }}
                />
                A · Kütüphane
              </label>
              <label>
                <input
                  type="radio"
                  name="poll"
                  onChange={() => {
                    click("option");
                    setVote(false);
                  }}
                />
                B · Atölye
              </label>
              <button disabled={busy || !vote}>Oyu gönder</button>
            </form>
          </>
        )}
        {step === 3 && question && (
          <>
            <span className="label">Kütüphane oyu · {remaining} sn</span>
            <h1 tabIndex={-1}>Oyu doğrula</h1>
            <p>
              {state === "insufficient_evidence"
                ? "Karar için yeterli kanıt yok."
                : "Bu işlem için ek kontrol gerekiyor."}{" "}
              Yanıt yalnızca bu oy için geçerli.
            </p>
            {remaining ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const answer = new FormData(e.currentTarget).get("answer");
                  run(async () => {
                    const result = await api("step-up/verify", {
                      ...action.current,
                      nonce: question.nonce,
                      answer,
                    });
                    if (result.error) {
                      if (!result.remaining) setStep(5);
                      setMessage("Yanıt eşleşmedi. Kalan deneme sayısı " + result.remaining);
                    } else await commit(result.grant);
                  });
                }}
              >
                <label>
                  {question.left} + {question.right} kaç eder?
                  <input
                    name="answer"
                    inputMode="numeric"
                    autoComplete="off"
                    pattern="[0-9]+"
                    required
                    maxLength={3}
                  />
                </label>
                <button disabled={busy}>Doğrula ve kaydet</button>
              </form>
            ) : (
              <p>Süre doldu. Oy gönderilmedi.</p>
            )}
          </>
        )}
        {done && (
          <>
            <h1 tabIndex={-1}>{step === 4 ? "Örnek oy kaydedildi" : "Toplama durdu"}</h1>
            {step === 4 && <p>Üç görevi tamamladın. Bu yerel işlem gerçek bir oylamayı etkilemez.</p>}
            {session && (
              <p className="break-all">
                Ziyaret kodu <code>{session}</code>
              </p>
            )}
          </>
        )}
        {step === 6 && <h1 tabIndex={-1}>Ziyaret verileri silindi</h1>}
        <p role="status">{busy ? "İşleniyor…" : ""}</p>
        {message && <p role="alert">{message}</p>}
      </article>
      <footer>
        {session && !done && (
          <button className="plain" disabled={busy} onClick={() => run(stop)}>
            {step === 3 ? "İptal et" : "Durdur"}
          </button>
        )}
        {done && session && <Link href="/research/review">Kararları incele</Link>}
        {session && (
          <button
            className="plain"
            disabled={busy}
            onClick={() =>
              run(async () => {
                collector.current?.stop();
                await api("sessions", undefined, session);
                pinned.current = null;
                setSession("");
                setStep(6);
              })
            }
          >
            İzni geri çek ve sil
          </button>
        )}
        {(done || step === 6) && (
          <button className="plain" onClick={() => location.reload()}>
            Yeni ziyaret
          </button>
        )}
      </footer>
    </>
  );
}
