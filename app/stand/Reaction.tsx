import { useState, useEffect, useRef, useCallback, type PointerEvent } from 'react';
import classes from './stand.module.css';
import { appendSample, geometry, maxSegmentSamples, sameFrame, tracePoint, traceSegment,
  type CaptureTrace, type TraceSample, type TraceSegment } from './trace';

interface ReactionProps {
  complete: (detail: string) => void;
}

type Phase = 'idle' | 'waiting' | 'ready' | 'result';

export function Reaction({ complete }: ReactionProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [round, setRound] = useState(0);
  const [times, setTimes] = useState<number[]>([]);
  const [reactionTime, setReactionTime] = useState(0);
  const [earlyClicks, setEarlyClicks] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRef = useRef(0);

  const waits = useRef<number[]>([]);
  if (waits.current.length === 0) {
    waits.current = [
      800 + Math.random() * 1200,
      1000 + Math.random() * 1500,
      600 + Math.random() * 1000,
    ];
  }

  const cleanup = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const handleStart = () => {
    setPhase('waiting');
    timerRef.current = setTimeout(() => {
      startRef.current = performance.now();
      setPhase('ready');
      timerRef.current = null;
    }, waits.current[round]);
  };

  const handleClick = () => {
    if (phase === 'waiting') {
      cleanup();
      setEarlyClicks((c) => c + 1);
      setReactionTime(-1);
      setPhase('result');
      return;
    }
    if (phase !== 'ready') return;

    const elapsed = performance.now() - startRef.current;
    const newTimes = [...times, elapsed];
    setTimes(newTimes);
    setReactionTime(elapsed);
    setPhase('result');

    if (newTimes.length >= 3) {
      const sorted = [...newTimes].sort((a, b) => a - b);
      const median = sorted.length % 2 === 0
        ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
        : sorted[Math.floor(sorted.length / 2)];
      complete(
        `Medyan tepki: ${Math.round(median)}ms, Erken basış: ${earlyClicks}`
      );
    }
  };

  const handleNext = () => {
    if (times.length >= 3) return;
    if (reactionTime === -1) {
      setReactionTime(0);
      setPhase('idle');
      return;
    }
    setRound((r) => r + 1);
    setReactionTime(0);
    setPhase('idle');
  };

  const buttonLabel =
    phase === 'idle' ? 'Hazır' :
    phase === 'waiting' ? 'Bekle' :
    phase === 'ready' ? 'Şimdi bas' :
    reactionTime === -1 ? 'Tekrar dene' : 'Devam';

  const isReady = phase === 'ready';

  const display =
    phase === 'result' && reactionTime > 0
      ? `${Math.round(reactionTime)}ms`
      : phase === 'result' && reactionTime === -1
      ? 'Çok erken! Tekrar deneyin.'
      : null;

  return (
    <div className={classes.reaction}>
      <div className={classes.instruction}>
        {times.length < 3
          ? `Tur ${times.length + 1} / 3. “Şimdi bas” yazısını görünce düğmeye bas.`
          : 'Tamamlandı'}
      </div>
      <button
        type="button"
        className={classes.button}
        style={
          isReady
            ? {
                backgroundColor: '#bff2a1',
                color: '#132b27',
              }
            : undefined
        }
        onClick={
          phase === 'idle' ? handleStart :
          phase === 'waiting' || phase === 'ready' ? handleClick :
          handleNext
        }
      >
        {buttonLabel}
      </button>
      {display && <div className={classes.feedback}>{display}</div>}
    </div>
  );
}

interface TargetProps {
  complete: (detail: string) => void;
  capture?: CaptureTrace;
}

export function Target({ complete, capture }: TargetProps) {
  const [current, setCurrent] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [done, setDone] = useState(false);
  const total = 6;
  const motion = useRef<TraceSample[]>([]);
  const pressed = useRef<{ start: number; segment: TraceSegment } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dimensions = useRef({ width: 0, height: 0 });

  function clearTrace() {
    motion.current = [];
    pressed.current = null;
  }

  useEffect(() => {
    if (!capture) return;
    document.addEventListener("visibilitychange", clearTrace);
    return () => document.removeEventListener("visibilitychange", clearTrace);
  }, [capture]);

  function checkedFrame() {
    const frame = frameRef.current?.getBoundingClientRect();
    if (!frame || frame.width <= 0 || frame.height <= 0) return;
    if (frame.width !== dimensions.current.width || frame.height !== dimensions.current.height) {
      clearTrace();
      dimensions.current = { width: frame.width, height: frame.height };
    }
    return frame;
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!capture || pressed.current) return;
    const frame = checkedFrame();
    const sample = frame && tracePoint(event, frame, 0, "move");
    if (!sample) return;
    motion.current.push(sample);
    while (motion.current.length > maxSegmentSamples - 2 || sample.t - motion.current[0].t > 2500) {
      motion.current.shift();
    }
  }

  function down(event: PointerEvent<HTMLButtonElement>) {
    if (!capture || event.button !== 0) return;
    const frame = checkedFrame();
    const sample = frame && tracePoint(event, frame, 0, "down");
    if (!frame || !sample) return;
    const window = motion.current.filter((point) => sample.t - point.t <= 2500);
    const start = window[0]?.t ?? sample.t;
    const segment = traceSegment("T2", current + 1, frame, geometry(frame, event.currentTarget.getBoundingClientRect()));
    for (const point of [...window, sample]) appendSample(segment, { ...point, t: point.t - start });
    pressed.current = { start, segment };
  }

  function up(event: PointerEvent<HTMLButtonElement>) {
    const frame = checkedFrame();
    const active = pressed.current;
    if (!frame || !active || !sameFrame(active.segment, frame)) return;
    appendSample(active.segment, tracePoint(event, frame, active.start, "up"));
  }

  const handleBoardClick = () => {
    if (done) return;
    setMisses((m) => m + 1);
  };

  const handleTargetClick = () => {
    if (pressed.current) capture?.(pressed.current.segment);
    clearTrace();
    const newHits = hits + 1;
    setHits(newHits);
    const next = current + 1;
    if (next >= total) {
      setDone(true);
      complete(`Hedefler: ${newHits}, Kaçırılan: ${misses}`);
    } else {
      setCurrent(next);
    }
  };

  const targetPositions = [
    { top: '20%', left: '22%' },
    { top: '15%', left: '70%' },
    { top: '48%', left: '45%' },
    { top: '65%', left: '18%' },
    { top: '60%', left: '75%' },
    { top: '82%', left: '50%' },
  ];

  return (
    <div className={classes.stage}>
      <div className={classes.instruction}>
        {done ? 'Bitti!' : `Hedef ${current + 1} / ${total} — Noktaya tıklayın`}
      </div>
      <div ref={frameRef} className={classes.board} onClick={handleBoardClick}
        onPointerMove={capture ? move : undefined} onPointerLeave={capture ? clearTrace : undefined}
        onPointerCancel={capture ? clearTrace : undefined}>
        {!done && (
          <button
            type="button"
            aria-label={`Hedef ${current + 1}`}
            className={classes.target}
            onPointerDown={capture ? down : undefined}
            onPointerUp={capture ? up : undefined}
            style={{
              top: targetPositions[current].top,
              left: targetPositions[current].left,
              width: '48px',
              height: '48px',
            }}
            onClick={(e) => {
              e.stopPropagation();
              handleTargetClick();
            }}
          />
        )}
      </div>
      <div className={classes.feedback}>
        İsabet: {hits} | Kaçırılan: {misses}
      </div>
    </div>
  );
}
