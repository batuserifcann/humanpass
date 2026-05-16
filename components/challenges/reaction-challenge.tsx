"use client";

import { useEffect, useRef, useState } from "react";

type ReactionPhase = "waiting" | "ready" | "too_early" | "passed";

type ReactionChallengeProps = {
  delayMs: number;
  windowMs: number;
  onPass: (clickedAt: number) => void;
  onFail: (reason: string) => void;
};

function playBeep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    osc.type = "sine";
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.2);
  } catch {
    // AudioContext not available (SSR/test)
  }
}

export function ReactionChallenge({
  delayMs,
  windowMs,
  onPass,
  onFail,
}: ReactionChallengeProps) {
  const [phase, setPhase] = useState<ReactionPhase>("waiting");
  const [dotCount, setDotCount] = useState(1);
  const windowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const passedRef = useRef(false);

  // Waiting animation dots
  useEffect(() => {
    if (phase !== "waiting") return;
    const id = setInterval(() => setDotCount((n) => (n % 3) + 1), 500);
    return () => clearInterval(id);
  }, [phase]);

  // Trigger "ready" after delay
  useEffect(() => {
    const id = setTimeout(() => {
      setPhase("ready");
      playBeep();

      // Auto-fail if window expires
      windowTimerRef.current = setTimeout(() => {
        if (!passedRef.current) {
          onFail("TOO_LATE");
        }
      }, windowMs + 500);
    }, delayMs);

    return () => {
      clearTimeout(id);
      if (windowTimerRef.current) clearTimeout(windowTimerRef.current);
    };
  }, [delayMs, windowMs, onFail]);

  const handleClick = () => {
    if (phase === "waiting") {
      setPhase("too_early");
      if (windowTimerRef.current) clearTimeout(windowTimerRef.current);
      onFail("TOO_EARLY");
      return;
    }

    if (phase === "ready") {
      passedRef.current = true;
      if (windowTimerRef.current) clearTimeout(windowTimerRef.current);
      setPhase("passed");
      onPass(Date.now());
    }
  };

  return (
    <div className="flex flex-col items-center gap-8 py-8">
      <div className="text-center">
        <h2 className="mb-2 text-lg font-bold text-text-primary">Refleks Testi</h2>
        <p className="text-sm text-text-secondary">
          Sinyali bekleyin, ardından en hızlı şekilde tıklayın.
        </p>
      </div>

      <button
        onClick={handleClick}
        disabled={phase === "too_early" || phase === "passed"}
        className={`flex h-48 w-48 flex-col items-center justify-center rounded-full border-4 text-center transition-all duration-150 ${
          phase === "waiting"
            ? "border-surface-border bg-surface-secondary text-text-muted hover:border-surface-border-light cursor-pointer"
            : phase === "ready"
              ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 scale-110 cursor-pointer animate-pulse"
              : phase === "too_early"
                ? "border-red-500/50 bg-red-50 text-red-600 cursor-not-allowed"
                : "border-monad-purple/50 bg-monad-purple/5 text-monad-purple cursor-not-allowed"
        }`}
      >
        {phase === "waiting" && (
          <>
            <span className="h-8 w-8 rounded-full border-2 border-text-muted bg-surface-secondary" />
            <span className="mt-2 text-lg font-bold">Bekleyin{".".repeat(dotCount)}</span>
          </>
        )}
        {phase === "ready" && (
          <>
            <span className="h-8 w-8 rounded-full bg-emerald-500" />
            <span className="mt-2 text-2xl font-black text-emerald-700">ŞİMDİ TIKLA!</span>
          </>
        )}
        {phase === "too_early" && (
          <>
            <span className="h-8 w-8 rounded-full bg-red-500" />
            <span className="mt-2 text-lg font-bold text-red-600">Çok erken!</span>
          </>
        )}
        {phase === "passed" && (
          <>
            <span className="h-8 w-8 rounded-full bg-monad-purple" />
            <span className="mt-2 text-lg font-bold text-monad-purple">İyi refleksler!</span>
          </>
        )}
      </button>

      {phase === "waiting" && (
        <p className="text-xs text-text-muted">Henüz tıklamayın — yeşil sinyali bekleyin.</p>
      )}
      {phase === "ready" && (
        <p className="text-xs text-emerald-600 font-semibold">Şimdi tıklayın!</p>
      )}
    </div>
  );
}
