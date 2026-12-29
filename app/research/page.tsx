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
    if (res.status === 410) throw new Error("The decision has expired. You can start a new visit.");
    if (res.status === 503)
      throw new Error("The lab is unavailable. Check the local server settings.");
    throw new Error("The action was not accepted. Check the session and decision record.");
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
          : "Connection lost. The result could not be verified. Check the decision record."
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
            {["Search", "Form", "Sample vote"].map((title, i) => (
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
                <span className="label">Local rehearsal · 3 tasks</span>
                <h1>One visit, three short tasks</h1>
                <p>
                  Find a product, fill in a sample form, and cast a sample vote. Use only the example
                  values shown on screen.
                </p>
              </div>
              <aside>
                <strong>What data is recorded?</strong>
                <p>
                  Movement and scroll summaries, focus, click order, key intervals, task durations, and
                  server request times.
                </p>
              </aside>
            </div>
            <p>
              Text, key values, IP address, and camera images are not recorded. Records stay on this
              computer. You can stop at any time or delete the data from this visit.
            </p>
            <label>
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              I am at least 18 years old. I voluntarily consent to the collection of the data described
              for this local rehearsal.
            </label>
            <button disabled={!checked || busy} onClick={() => run(begin)}>
              Consent and start
            </button>
          </>
        )}
        {step === 0 && (
          <>
            <h1 tabIndex={-1}>Find the product</h1>
            <p>
              Search the catalog for code <strong>M42</strong> and select the matching notebook.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                click("search");
                setFound(true);
              }}
            >
              <label>
                Product code
                <input
                  autoComplete="off"
                  required
                  pattern="M42"
                  maxLength={3}
                  onChange={() => setFound(false)}
                />
              </label>
              <button disabled={busy}>Search</button>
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
                M42 · Ruled notebook
              </button>
            )}
          </>
        )}
        {step === 1 && (
          <>
            <h1 tabIndex={-1}>Fill in the form</h1>
            <p>
              Enter <strong>Blue</strong> as the sample color and choose <strong>2</strong> as the
              quantity.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                click("submit");
                run(finish);
              }}
            >
              <label>
                Color
                <input autoComplete="off" required pattern="Blue" maxLength={4} />
              </label>
              <label>
                Quantity
                <select required defaultValue="">
                  <option value="">Select</option>
                  <option value="2">2</option>
                </select>
              </label>
              <button disabled={busy}>Submit form</button>
            </form>
          </>
        )}
        {step === 2 && (
          <>
            <h1 tabIndex={-1}>Cast a sample vote</h1>
            <p>
              In the trial poll, mark option <strong>A · Library</strong>.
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
                A · Library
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
                B · Workshop
              </label>
              <button disabled={busy || !vote}>Submit vote</button>
            </form>
          </>
        )}
        {step === 3 && question && (
          <>
            <span className="label">Library vote · {remaining} s</span>
            <h1 tabIndex={-1}>Verify the vote</h1>
            <p>
              {state === "insufficient_evidence"
                ? "There is not enough evidence for a decision."
                : "This action requires an extra check."}{" "}
              The answer applies only to this vote.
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
                      setMessage("The answer did not match. Attempts remaining: " + result.remaining);
                    } else await commit(result.grant);
                  });
                }}
              >
                <label>
                  What is {question.left} + {question.right}?
                  <input
                    name="answer"
                    inputMode="numeric"
                    autoComplete="off"
                    pattern="[0-9]+"
                    required
                    maxLength={3}
                  />
                </label>
                <button disabled={busy}>Verify and save</button>
              </form>
            ) : (
              <p>Time ran out. The vote was not submitted.</p>
            )}
          </>
        )}
        {done && (
          <>
            <h1 tabIndex={-1}>{step === 4 ? "Sample vote recorded" : "Collection stopped"}</h1>
            {step === 4 && <p>You completed the three tasks. This local action does not affect a real vote.</p>}
            {session && (
              <p className="break-all">
                Visit code <code>{session}</code>
              </p>
            )}
          </>
        )}
        {step === 6 && <h1 tabIndex={-1}>Visit data deleted</h1>}
        <p role="status">{busy ? "Processing…" : ""}</p>
        {message && <p role="alert">{message}</p>}
      </article>
      <footer>
        {session && !done && (
          <button className="plain" disabled={busy} onClick={() => run(stop)}>
            {step === 3 ? "Cancel" : "Stop"}
          </button>
        )}
        {done && session && <Link href="/research/review">Review decisions</Link>}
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
            Withdraw consent and delete
          </button>
        )}
        {(done || step === 6) && (
          <button className="plain" onClick={() => location.reload()}>
            New visit
          </button>
        )}
      </footer>
    </>
  );
}
