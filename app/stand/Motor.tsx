"use client";

import { useRef, useState, useCallback, useEffect, type PointerEvent } from "react";
import css from "./stand.module.css";
import { appendSample, geometry, sameFrame, tracePoint, traceSegment,
  type CaptureTrace, type TraceSegment } from "./trace";

interface RingProps {
  complete: (detail: string) => void;
  capture?: CaptureTrace;
}

interface PlaceProps {
  complete: (detail: string) => void;
  capture?: CaptureTrace;
}

type ActiveTrace = { start: number; segment: TraceSegment; width: number; height: number };

export function Ring({ complete, capture }: RingProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [feedback, setFeedback] = useState<string>("");
  const [drawing, setDrawing] = useState(false);
  const pathRef = useRef<{ x: number; y: number }[]>([]);
  const [metrics, setMetrics] = useState({ count: 0, error: 0 });
  const stroke = useRef<ActiveTrace | null>(null);
  const recorded = useRef(false);

  const centerX = 150;
  const centerY = 150;
  const radius = 80;
  const startX = centerX + radius;
  const startY = centerY;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Guide circle
    ctx.strokeStyle = "rgba(191, 242, 161, 0.3)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Start dot
    ctx.fillStyle = "#bff2a1";
    ctx.beginPath();
    ctx.arc(startX, startY, 6, 0, Math.PI * 2);
    ctx.fill();

    // Ephemeral path
    if (pathRef.current.length > 0) {
      ctx.strokeStyle = "#bff2a1";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pathRef.current[0].x, pathRef.current[0].y);
      for (let i = 1; i < pathRef.current.length; i++) {
        ctx.lineTo(pathRef.current[i].x, pathRef.current[i].y);
      }
      ctx.stroke();
    }
  }, [centerX, centerY, radius, startX, startY]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    if (!capture) return;
    function interrupt() { if (stroke.current) stroke.current.segment.truncated = true; }
    document.addEventListener("visibilitychange", interrupt);
    return () => document.removeEventListener("visibilitychange", interrupt);
  }, [capture]);

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas || !e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      setDrawing(true);
      pathRef.current = [];
      setMetrics({ count: 0, error: 0 });
      setFeedback("");
      if (capture && !recorded.current && e.pointerType === "mouse") {
        const frame = canvas.getBoundingClientRect();
        const start = performance.now();
        const point = tracePoint(e, frame, start, "down");
        if (point) {
          const diagonal = Math.hypot(frame.width, frame.height);
          const segment = traceSegment("T3", 1, frame, {
            x: frame.width / 2 / diagonal, y: frame.height / 2 / diagonal,
            width: (2 * radius / 300) * frame.width / diagonal,
            height: (2 * radius / 300) * frame.height / diagonal,
          });
          appendSample(segment, point);
          stroke.current = { start, segment, width: frame.width, height: frame.height };
          recorded.current = true;
        }
      }
    },
    [capture, radius],
  );

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLCanvasElement>) => {
      if (!drawing || !e.isPrimary) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * canvas.width / rect.width;
      const y = (e.clientY - rect.top) * canvas.height / rect.height;
      if (stroke.current && !stroke.current.segment.truncated) {
        const active = stroke.current;
        const point = tracePoint(e, rect, active.start, "move");
        if (!point || rect.width !== active.width || rect.height !== active.height) active.segment.truncated = true;
        else appendSample(active.segment, point);
      }

      pathRef.current.push({ x, y });

      const dx = x - centerX;
      const dy = y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const error = Math.abs(dist - radius);

      setMetrics((prev) => ({
        count: prev.count + 1,
        error: prev.error + error,
      }));

      draw();
    },
    [drawing, centerX, centerY, radius, draw],
  );

  const handlePointerUp = useCallback((event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    setDrawing(false);
    const active = stroke.current;
    if (active) {
      if (!active.segment.truncated) {
        const frame = event.currentTarget.getBoundingClientRect();
        const point = tracePoint(event, frame, active.start, "up");
        if (!point || frame.width !== active.width || frame.height !== active.height) active.segment.truncated = true;
        else appendSample(active.segment, point);
      }
      capture?.(active.segment);
      stroke.current = null;
    }

    const path = pathRef.current;
    const avgError = metrics.count > 0 ? metrics.error / metrics.count : 0;

    // Check angular coverage: divide circle into 12 sectors (30° each)
    const sectorsHit = new Set<number>();
    for (const pt of path) {
      const dx = pt.x - centerX;
      const dy = pt.y - centerY;
      let angle = Math.atan2(dy, dx);
      if (angle < 0) angle += Math.PI * 2;
      const sector = Math.floor(angle / (Math.PI / 6));
      sectorsHit.add(sector);
    }

    const coverageCount = sectorsHit.size;

    if (metrics.count >= 20 && coverageCount >= 9 && avgError < 30) {
      complete(
        `Yol tamamlandı: ${metrics.count} nokta, ${coverageCount}/12 sektör, ortalama radyal hata ${avgError.toFixed(1)}px`,
      );
    } else {
      setFeedback("Yeterli değil, tekrar dene");
    }

    // Immediate reset
    setMetrics({ count: 0, error: 0 });
    pathRef.current = [];
    draw();
  }, [drawing, metrics, complete, draw, centerX, centerY, capture]);

  const handlePointerCancel = useCallback(() => {
    if (!drawing) return;
    setDrawing(false);
    // Clear incomplete stroke
    setMetrics({ count: 0, error: 0 });
    pathRef.current = [];
    if (stroke.current) {
      stroke.current.segment.truncated = true;
      capture?.(stroke.current.segment);
      stroke.current = null;
    }
    draw();
  }, [drawing, draw, capture]);

  return (
    <div>
      <p className={css.instruction}>Daireyi takip et</p>
      <div className={css.board}>
        <canvas
          ref={canvasRef}
          width={300}
          height={300}
          className={css.ring}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onLostPointerCapture={handlePointerCancel}
          aria-label="Daire çizim alanı"
        />
      </div>
      {feedback && <div className={css.feedback}>{feedback}</div>}
    </div>
  );
}

type Shape = "Daire" | "Kare";

export function Place({ complete, capture }: PlaceProps) {
  const [chosen, setChosen] = useState<"Daire" | "Kare" | null>(null);
  const [placed, setPlaced] = useState<{ Daire: boolean; Kare: boolean }>({
    Daire: false,
    Kare: false,
  });
  const [wrong, setWrong] = useState(0);
  const field = useRef<HTMLDivElement>(null);
  const slots = useRef<Partial<Record<Shape, HTMLDivElement>>>({});
  const attempted = useRef(new Set<Shape>());
  const drag = useRef<{ shape: Shape; pointerId: number; initialX: number; initialY: number; moved: boolean; trace?: ActiveTrace } | null>(null);
  const [dragPosition, setDragPosition] = useState<{ x: number; y: number; shape: Shape }>();

  useEffect(() => {
    if (!capture) return;
    function interrupt() {
      const active = drag.current?.trace;
      if (active) active.segment.truncated = true;
    }
    document.addEventListener("visibilitychange", interrupt);
    return () => document.removeEventListener("visibilitychange", interrupt);
  }, [capture]);

  const handleChoose = useCallback(
    (shape: "Daire" | "Kare") => {
      if (placed[shape]) return;
      setChosen(shape);
    },
    [placed],
  );

  const handlePlace = useCallback(
    (slot: "Daire" | "Kare") => {
      if (!chosen || placed[chosen]) return;

      if (chosen === slot) {
        setPlaced((prev) => ({ ...prev, [slot]: true }));
        setChosen(null);

        const newPlaced = { ...placed, [slot]: true };
        if (newPlaced.Daire && newPlaced.Kare) {
          complete(`Her iki şekil yerleştirildi, ${wrong} yanlış deneme`);
        }
      } else {
        setWrong((w) => w + 1);
        setChosen(null);
      }
    },
    [chosen, placed, wrong, complete],
  );

  const handleDragStart = useCallback(
    (e: React.DragEvent, shape: "Daire" | "Kare") => {
      e.dataTransfer.setData("text/plain", shape);
      setChosen(shape);
    },
    [],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, slot: "Daire" | "Kare") => {
      e.preventDefault();
      const shape = e.dataTransfer.getData("text/plain") as "Daire" | "Kare";
      if (shape !== "Daire" && shape !== "Kare") return;
      if (placed[shape]) return;

      if (shape === slot) {
        const newPlaced = { ...placed, [slot]: true };
        setPlaced(newPlaced);
        setChosen(null);
        if (newPlaced.Daire && newPlaced.Kare) {
          complete(`Her iki şekil yerleştirildi, ${wrong} yanlış deneme`);
        }
      } else {
        setWrong((w) => w + 1);
        setChosen(null);
      }
    },
    [placed, wrong, complete],
  );

  function startDrag(event: PointerEvent<HTMLDivElement>, shape: Shape) {
    if (!capture || !event.isPrimary || event.pointerType !== "mouse" || event.button !== 0 || placed[shape]) return;
    const frame = field.current?.getBoundingClientRect();
    const slot = slots.current[shape];
    if (!frame || !slot) return;
    const start = performance.now();
    const point = tracePoint(event, frame, start, "down");
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const segment = traceSegment("T4", shape === "Daire" ? 1 : 2, frame, geometry(frame, slot.getBoundingClientRect()));
    appendSample(segment, point);
    drag.current = { shape, pointerId: event.pointerId, initialX: event.clientX, initialY: event.clientY, moved: false,
      trace: attempted.current.has(shape) ? undefined : { start, segment, width: frame.width, height: frame.height } };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    const frame = field.current?.getBoundingClientRect();
    if (!active || active.pointerId !== event.pointerId || !frame) return;
    if (!active.moved && Math.hypot(event.clientX - active.initialX, event.clientY - active.initialY) < 7) return;
    active.moved = true;
    const trace = active.trace;
    if (trace && !trace.segment.truncated) {
      const point = tracePoint(event, frame, trace.start, "move");
      if (!point || frame.width !== trace.width || frame.height !== trace.height) trace.segment.truncated = true;
      else appendSample(trace.segment, point);
    }
    setDragPosition({ x: event.clientX, y: event.clientY, shape: active.shape });
  }

  function endDrag(event: PointerEvent<HTMLDivElement>, canceled = false) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    drag.current = null;
    setDragPosition(undefined);
    if (!active.moved) return;
    attempted.current.add(active.shape);
    const frame = field.current?.getBoundingClientRect();
    const trace = active.trace;
    if (trace) {
      const point = frame && tracePoint(event, frame, trace.start, "up");
      if (!canceled && point && frame && sameFrame(trace.segment, frame) &&
        frame.width === trace.width && frame.height === trace.height && !trace.segment.truncated) appendSample(trace.segment, point);
      else trace.segment.truncated = true;
      capture?.(trace.segment);
    }
    if (canceled) return;
    const bounds = slots.current[active.shape]?.getBoundingClientRect();
    if (!bounds || event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom) {
      setWrong((previous) => previous + 1);
      return;
    }
    const next = { ...placed, [active.shape]: true };
    setPlaced(next);
    setChosen(null);
    if (next.Daire && next.Kare) complete(`Her iki şekil yerleştirildi, ${wrong} yanlış deneme`);
  }

  function dragHandlers(shape: Shape) {
    return capture ? {
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => startDrag(event, shape),
      onPointerMove: moveDrag,
      onPointerUp: (event: PointerEvent<HTMLDivElement>) => endDrag(event),
      onPointerCancel: (event: PointerEvent<HTMLDivElement>) => endDrag(event, true),
      onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => endDrag(event, true),
    } : {};
  }

  return (
    <div ref={field}>
      <p className={css.instruction}>Şekilleri yuvalarına yerleştir</p>

      <div className={css.grid}>
        <div>
          <div
            className={css.choice}
            role="button"
            tabIndex={0}
            draggable={!capture && !placed.Daire}
            {...dragHandlers("Daire")}
            onClick={() => handleChoose("Daire")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleChoose("Daire");
              }
            }}
            onDragStart={(e) => handleDragStart(e, "Daire")}
            aria-pressed={chosen === "Daire"}
            aria-disabled={placed.Daire}
          >
            {placed.Daire ? "✓ Daire yerleştirildi" : "Daire"}
          </div>
        </div>
        <div>
          <div
            className={css.choice}
            role="button"
            tabIndex={0}
            draggable={!capture && !placed.Kare}
            {...dragHandlers("Kare")}
            onClick={() => handleChoose("Kare")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleChoose("Kare");
              }
            }}
            onDragStart={(e) => handleDragStart(e, "Kare")}
            aria-pressed={chosen === "Kare"}
            aria-disabled={placed.Kare}
          >
            {placed.Kare ? "✓ Kare yerleştirildi" : "Kare"}
          </div>
        </div>
      </div>

      <div className={css.grid}>
        <div
          ref={(node) => { slots.current.Daire = node ?? undefined; }}
          className={css.board}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDrop(e, "Daire")}
          onClick={() => chosen && handlePlace("Daire")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (chosen) handlePlace("Daire");
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="Daire yuvası"
        >
          <p className={css.instruction}>Daire yuvası</p>
        </div>
        <div
          ref={(node) => { slots.current.Kare = node ?? undefined; }}
          className={css.board}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDrop(e, "Kare")}
          onClick={() => chosen && handlePlace("Kare")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (chosen) handlePlace("Kare");
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="Kare yuvası"
        >
          <p className={css.instruction}>Kare yuvası</p>
        </div>
      </div>

      {wrong > 0 && (
        <div className={css.feedback}>{wrong} yanlış yerleştirme</div>
      )}
      {dragPosition && <span className={css.dragGhost} aria-hidden="true"
        style={{ left: dragPosition.x, top: dragPosition.y }}>{dragPosition.shape}</span>}

      <button
        type="button"
        className={css.secondary}
        onClick={() => {
          setChosen(null);
          setPlaced({ Daire: false, Kare: false });
          setWrong(0);
        }}
      >
        Sıfırla
      </button>
    </div>
  );
}
