"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Challenge } from "@/lib/risk/v2/challenges";

type VerificationProps = {
  question: Challenge["question"];
  remaining: number;
  busy: boolean;
  error: string | null;
  onSubmit: (selected: string[]) => void;
  onAlternative: () => void;
  onCancel: () => void;
};

export function Verification(props: VerificationProps) {
  const { question, remaining } = props;
  const key = [
    question.kind,
    question.prompt,
    question.count,
    question.options.join("\u0000"),
    remaining,
  ].join("|");

  return <VerificationForm key={key} {...props} />;
}

function VerificationForm({
  question,
  remaining,
  busy,
  error,
  onSubmit,
  onAlternative,
  onCancel,
}: VerificationProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const promptRef = useRef<HTMLLegendElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    promptRef.current?.focus();
  }, [question]);

  useEffect(() => {
    if (error !== null) errorRef.current?.focus();
  }, [error]);

  function choose(option: string): void {
    if (question.count === 1) {
      setSelected([option]);
      return;
    }
    setSelected((current) => {
      if (current.includes(option)) return current.filter((item) => item !== option);
      if (current.length >= question.count) return current;
      return [...current, option];
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy || selected.length !== question.count) return;
    onSubmit(selected);
  }

  const orderText =
    selected.length > 0
      ? `Selection order: ${selected.map((item, index) => `${index + 1}. ${item}`).join(", ")}`
      : "No selection made yet";

  return (
    <form onSubmit={handleSubmit} aria-busy={busy}>
      <fieldset disabled={busy}>
        <legend ref={promptRef} tabIndex={-1}>
          {question.prompt}
        </legend>
        <div>
          {question.options.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={selected.includes(option)}
              disabled={busy}
              onClick={() => choose(option)}
            >
              {option}
            </button>
          ))}
        </div>
        {question.count > 1 && (
          <button type="button" disabled={busy} onClick={() => setSelected([])}>
            Reset
          </button>
        )}
      </fieldset>
      <p aria-live="polite" aria-atomic="true">
        {orderText}. Attempts remaining: {remaining}
      </p>
      {busy && <p role="status">Verifying…</p>}
      {error !== null && (
        <div ref={errorRef} role="alert" tabIndex={-1}>
          {error}
        </div>
      )}
      <div>
        <button type="submit" disabled={busy || selected.length !== question.count}>
          Verify
        </button>
        {question.kind !== "accessible" && (
          <button type="button" disabled={busy} onClick={onAlternative}>
            Accessible option
          </button>
        )}
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
