'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import styles from './stand.module.css';
import { appendSample, geometry, tracePoint, traceSegment, type CaptureTrace, type TraceSegment } from "./trace";

type Props = { complete: (detail: string) => void; capture?: CaptureTrace };

export function Slider({ complete }: Props) {
  const [target, setTarget] = useState<number>(30);
  const [value, setValue] = useState<number>(50);
  const [count, setCount] = useState<number>(0);
  const [cumulativeError, setCumulativeError] = useState<number>(0);
  const done = count >= 2;

  const confirm = () => {
    if (done) return;
    const err = Math.abs(value - target);
    const newCount = count + 1;
    const newCum = cumulativeError + err;
    setCount(newCount);
    setCumulativeError(newCum);
    if (target === 30) setTarget(75);
    if (newCount >= 2) {
      const mean = newCum / newCount;
      complete(`Error ${mean.toFixed(3)}`);
    }
  };

  return (
    <div>
      <p className={styles.instruction}>
        {done
          ? 'Completed'
          : `Target ${target}`}
      </p>
      <div className={styles.track}>
        <input
          type="range"
          min={0}
          max={100}
          value={value}
          onChange={(e) => setValue(Number(e.target.value))}
          aria-label="Setting"
          disabled={done}
          style={{ width: '100%', display: 'block' }}
        />
      </div>
      <button className={styles.button} onClick={confirm} disabled={done}>
        Confirm
      </button>
      <div className={styles.feedback}>
        {count > 0 && (
          <span>Average error {(cumulativeError / count).toFixed(3)}</span>
        )}
      </div>
    </div>
  );
}

export function Follow({ complete, capture }: Props) {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [starPos, setStarPos] = useState<number>(50);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const starRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const countRef = useRef<number>(0);
  const observedMsRef = useRef(0);
  const cumErrorRef = useRef<number>(0);
  const pointerRef = useRef<{ x: number; active: boolean }>({
    x: 0,
    active: false,
  });
  const trace = useRef<{ segment: TraceSegment; start: number; width: number; height: number } | null>(null);
  const partNumber = useRef(0);

  const finishTrace = useCallback((interrupted: boolean) => {
    const active = trace.current;
    trace.current = null;
    if (!active) return;
    if (interrupted) active.segment.truncated = true;
    capture?.(active.segment);
  }, [capture]);

  const finalize = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    finishTrace(false);
    setPhase('done');
  }, [finishTrace]);

  useEffect(() => {
    if (phase !== 'running') return;
    startRef.current = performance.now();
    countRef.current = 0;
    observedMsRef.current = 0;
    cumErrorRef.current = 0;
    partNumber.current = 0;
    const DURATION = 8000;
    let previousFrame = startRef.current;

    const loop = (t: number) => {
      const elapsed = t - startRef.current;
      if (elapsed >= DURATION) {
        finalize();
        return;
      }
      const cyc = (elapsed / DURATION) * Math.PI * 4;
      const pct = 50 + 40 * Math.sin(cyc);
      setStarPos(pct);
      const frameDuration = t - previousFrame;
      previousFrame = t;
      if (pointerRef.current.active && frameDuration > 0 && frameDuration <= 100) {
        observedMsRef.current += frameDuration;
        countRef.current += 1;
        cumErrorRef.current += Math.abs(pointerRef.current.x - pct);
      }
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    const onHidden = () => {
      if (document.hidden) {
        pointerRef.current.active = false;
        finishTrace(true);
      }
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [phase, finalize, finishTrace]);

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track || phase !== 'running') return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    if (capture && e.pointerType === "mouse") {
      const time = performance.now();
      const elapsed = time - startRef.current;
      const star = starRef.current;
      if (trace.current && (trace.current.width !== rect.width || trace.current.height !== rect.height)) finishTrace(true);
      if (star && elapsed >= 0 && elapsed < 8000) {
        if (!trace.current && partNumber.current < 12 && tracePoint(e, rect, time, "move")) {
          const segment = traceSegment("T6", ++partNumber.current, rect, geometry(rect, star.getBoundingClientRect()), Math.floor(elapsed));
          trace.current = { segment, start: time, width: rect.width, height: rect.height };
        }
        const active = trace.current;
        if (active) appendSample(active.segment, tracePoint(e, rect, active.start, "move"));
      }
    }
    pointerRef.current.x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    pointerRef.current.active = true;
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
    finishTrace(true);
  };

  const handleContinue = () => {
    if (observedMsRef.current < 6000 || countRef.current === 0) {
      complete('Not enough tracking data');
    } else {
      const mean = cumErrorRef.current / countRef.current;
      const norm = Math.min(1, mean / 80);
      complete(`Average tracking error ${Math.round(norm * 100)}%`);
    }
  };

  return (
    <div>
      <p className={styles.instruction}>
        {phase === 'idle' ? 'Start tracking' : 'Follow the star with your pointer.'}
      </p>
      <div
        ref={trackRef}
        className={styles.track}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerLeave}
        onPointerUp={(event) => {
          if (event.pointerType !== 'mouse') handlePointerLeave();
        }}
        style={{ position: 'relative', touchAction: 'none' }}
      >
        <span
          ref={starRef}
          aria-hidden
          style={{
            position: 'absolute',
            left: `${starPos}%`,
            top: '50%',
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            fontSize: '2rem',
            color: '#bff2a1',
          }}
        >
          ★
        </span>
      </div>
      {phase === 'idle' && (
        <button
          className={styles.button}
          onClick={() => setPhase('running')}
        >
          Start tracking
        </button>
      )}
      {phase === 'done' && (
        <button
          className={styles.button}
          onClick={handleContinue}
        >
          Continue
        </button>
      )}
    </div>
  );
}
