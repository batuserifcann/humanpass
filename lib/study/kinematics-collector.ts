/**
 * Privacy-preserving browser kinematics extractor (2500ms pre-action window).
 * Raw (x, y) coordinates remain strictly in transient client memory and are wiped on finish();
 * only the 8 dimensionless / rate-normalized biomechanical features and modality counts are exported.
 */
export const KINEMATIC_FEATURE_VERSION = "kinematics-2500ms-v1" as const;
export const KINEMATIC_WINDOW_MS = 2500;
export const DEFAULT_VIEWPORT_DIAGONAL = Math.hypot(1280, 1024);

export const KINEMATIC_FEATURE_NAMES = [
  "window_move_density",
  "approach_density_1s",
  "path_efficiency",
  "speed_cv",
  "deceleration_ratio",
  "angle_entropy",
  "dt_cv",
  "click_hold_log_ms",
] as const;

export type KinematicFeatureName = (typeof KINEMATIC_FEATURE_NAMES)[number];
export type KinematicFeatures = Record<KinematicFeatureName, number>;

export type InputModality = "mouse" | "touch" | "pen" | "keyboard_only" | "none";

export type ModalitySummary = {
  primaryModality: InputModality;
  mouseMoveCount: number;
  mousePressCount: number;
  touchPressCount: number;
  penPressCount: number;
  keyboardActionCount: number;
};

export type RawKinematicEvent = {
  t: number;
  x: number;
  y: number;
  type: "mousemove" | "mousedown" | "mouseup" | "click" | "keydown";
  pointerType?: "mouse" | "touch" | "pen" | "";
  /** MouseEvent.detail === 0 on click indicates keyboard activation (Enter/Space) without pointer press. */
  detail?: number;
};

function mean(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < xs.length; i++) sum += xs[i];
  return sum / xs.length;
}

function stdPop(xs: readonly number[], mu: number): number {
  if (xs.length === 0) return 0;
  let acc = 0;
  for (let i = 0; i < xs.length; i++) {
    const d = xs[i] - mu;
    acc += d * d;
  }
  return Math.sqrt(acc / xs.length);
}

/** Matches numpy.percentile(xs, q, method="linear") exactly. */
function percentileLinear(xs: readonly number[], q: number): number {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const pos = (q / 100) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const frac = pos - lo;
  return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
}

export function summarizeModality(events: readonly RawKinematicEvent[]): ModalitySummary {
  let mouseMoveCount = 0;
  let mousePressCount = 0;
  let touchPressCount = 0;
  let penPressCount = 0;
  let keyboardActionCount = 0;

  for (const ev of events) {
    const pType = ev.pointerType ?? "mouse";
    if (ev.type === "mousemove" && pType === "mouse") {
      mouseMoveCount++;
    } else if (ev.type === "mousedown") {
      if (pType === "touch") touchPressCount++;
      else if (pType === "pen") penPressCount++;
      else mousePressCount++;
    } else if (ev.type === "keydown") {
      keyboardActionCount++;
    } else if (ev.type === "click" && ev.detail === 0) {
      keyboardActionCount++;
    }
  }

  // Fallback when legacy streams supply click (detail !== 0) without explicit mousedown
  if (mousePressCount === 0 && touchPressCount === 0 && penPressCount === 0) {
    const pointerClicks = events.filter(
      (e) => e.type === "click" && (e.detail === undefined || e.detail > 0) && (e.pointerType ?? "mouse") === "mouse"
    ).length;
    if (pointerClicks > 0 && keyboardActionCount === 0) {
      mousePressCount = pointerClicks;
    }
  }

  let primaryModality: InputModality = "none";
  if (mousePressCount > 0) primaryModality = "mouse";
  else if (touchPressCount > 0) primaryModality = "touch";
  else if (penPressCount > 0) primaryModality = "pen";
  else if (keyboardActionCount > 0) primaryModality = "keyboard_only";
  else if (mouseMoveCount >= 4) primaryModality = "mouse";

  return {
    primaryModality,
    mouseMoveCount,
    mousePressCount,
    touchPressCount,
    penPressCount,
    keyboardActionCount,
  };
}

export function extractActionWindowFeatures(
  events: readonly RawKinematicEvent[],
  diagonal = DEFAULT_VIEWPORT_DIAGONAL
): KinematicFeatures {
  const safeDiag = Number.isFinite(diagonal) && diagonal > 1 ? diagonal : DEFAULT_VIEWPORT_DIAGONAL;
  const rawMoves: { t: number; x: number; y: number }[] = [];
  const downs: { t: number; x: number; y: number }[] = [];
  const ups: { t: number; x: number; y: number }[] = [];
  const fallbackClicks: { t: number; x: number; y: number }[] = [];

  for (const ev of events) {
    if (ev.type === "keydown") continue;
    if ((ev.pointerType ?? "mouse") !== "mouse") continue;
    if (!Number.isFinite(ev.t) || !Number.isFinite(ev.x) || !Number.isFinite(ev.y)) continue;
    if (ev.type === "mousemove") {
      const prev = rawMoves[rawMoves.length - 1];
      if (!prev || prev.x !== ev.x || prev.y !== ev.y) {
        rawMoves.push({ t: ev.t, x: ev.x, y: ev.y });
      }
    } else if (ev.type === "mousedown") {
      downs.push({ t: ev.t, x: ev.x, y: ev.y });
    } else if (ev.type === "mouseup") {
      ups.push({ t: ev.t, x: ev.x, y: ev.y });
    } else if (ev.type === "click" && (ev.detail === undefined || ev.detail > 0)) {
      fallbackClicks.push({ t: ev.t, x: ev.x, y: ev.y });
    }
  }

  const presses =
    downs.length > 0
      ? downs
      : fallbackClicks.length > 0
        ? fallbackClicks
        : [{ t: rawMoves.length > 0 ? rawMoves[rawMoves.length - 1].t : 1000, x: 0, y: 0 }];

  const holdByDown = new Map<number, number>();
  let upIdx = 0;
  for (let i = 0; i < downs.length; i++) {
    const td = downs[i].t;
    while (upIdx < ups.length && ups[upIdx].t < td) upIdx++;
    if (upIdx < ups.length && ups[upIdx].t - td <= 1000) {
      holdByDown.set(i, Math.max(0, ups[upIdx].t - td));
      upIdx++;
    }
  }

  const perAction: number[][] = [];

  for (let pIdx = 0; pIdx < presses.length; pIdx++) {
    const tc = presses[pIdx].t;
    let moves: { t: number; x: number; y: number }[] = [];
    let n1s = 0;

    if (rawMoves.length > 0) {
      let win = rawMoves.filter((m) => m.t >= tc - KINEMATIC_WINDOW_MS && m.t <= tc);
      if (win.length < 4) {
        const prior = rawMoves.filter((m) => m.t <= tc);
        if (prior.length > 0) {
          const tLast = prior[prior.length - 1].t;
          win = rawMoves.filter((m) => m.t >= tLast - KINEMATIC_WINDOW_MS && m.t <= tLast);
        }
      }
      moves = win;
      const in1s = rawMoves.filter((m) => m.t >= tc - 1000 && m.t <= tc).length;
      n1s = in1s > 0 ? in1s : Math.min(moves.length, 15);
    }

    const nMoves = moves.length;
    const winDensity = Math.log10(1 + nMoves);
    const appDensity = Math.log10(1 + n1s);

    const dts: number[] = [];
    const speeds: number[] = [];
    const vectors: { dx: number; dy: number; dist: number }[] = [];
    let pathLen = 0;

    for (let i = 1; i < nMoves; i++) {
      const m0 = moves[i - 1];
      const m1 = moves[i];
      const dt = m1.t - m0.t;
      const dx = (m1.x - m0.x) / safeDiag;
      const dy = (m1.y - m0.y) / safeDiag;
      const dist = Math.hypot(dx, dy);
      pathLen += dist;
      if (dt >= 4 && dt <= 250 && dist > 0) {
        dts.push(dt);
        speeds.push(dist / (dt / 1000));
      }
      if (dt <= 300 && dist > 1e-5) {
        vectors.push({ dx, dy, dist });
      }
    }

    let pathEff = 0;
    if (nMoves >= 3 && pathLen > 0.005) {
      const netD = Math.hypot(moves[nMoves - 1].x - moves[0].x, moves[nMoves - 1].y - moves[0].y) / safeDiag;
      pathEff = Math.min(1, netD / pathLen);
    } else if (nMoves === 2) {
      pathEff = 1;
    }

    const muSp = mean(speeds);
    const speedCv = speeds.length >= 3 ? stdPop(speeds, muSp) / (muSp + 1e-9) : 0;

    const muDt = mean(dts);
    const dtCv = dts.length >= 3 ? stdPop(dts, muDt) / (muDt + 1e-9) : 0;

    let decel = 0;
    if (speeds.length >= 4 && Math.max(...speeds) > 1e-6) {
      const tLastM = moves[nMoves - 1].t;
      const lateSp: number[] = [];
      for (let i = 1; i < nMoves; i++) {
        const dt = moves[i].t - moves[i - 1].t;
        if (dt >= 4 && dt <= 250 && moves[i].t >= tLastM - 200) {
          const d = Math.hypot(moves[i].x - moves[i - 1].x, moves[i].y - moves[i - 1].y) / safeDiag;
          lateSp.push(d / (dt / 1000));
        }
      }
      const peakSp = percentileLinear(speeds, 90);
      const endSp = lateSp.length > 0 ? mean(lateSp) : speeds[speeds.length - 1];
      decel = Math.min(1.5, endSp / (peakSp + 1e-9));
    }

    const angles: number[] = [];
    for (let i = 1; i < vectors.length; i++) {
      const v0 = vectors[i - 1];
      const v1 = vectors[i];
      const cosA = Math.max(-1, Math.min(1, (v0.dx * v1.dx + v0.dy * v1.dy) / (v0.dist * v1.dist)));
      angles.push(Math.acos(cosA));
    }
    let angEnt = 0;
    if (angles.length >= 4) {
      const counts = [0, 0, 0, 0, 0, 0, 0, 0];
      const stepRad = Math.PI / 8;
      for (const a of angles) {
        const b = Math.min(7, Math.max(0, Math.floor(a / stepRad)));
        counts[b]++;
      }
      const totalA = angles.length;
      let h = 0;
      for (const c of counts) {
        if (c > 0) {
          const p = c / totalA;
          h -= p * Math.log2(p);
        }
      }
      angEnt = h / 3;
    }

    const holdMs = downs.length > 0 ? (holdByDown.get(pIdx) ?? 0) : 0;
    const holdLog = Math.log10(1 + holdMs);

    perAction.push([
      winDensity,
      appDensity,
      pathEff,
      Math.min(5, speedCv),
      decel,
      angEnt,
      Math.min(5, dtCv),
      holdLog,
    ]);
  }

  const avg = KINEMATIC_FEATURE_NAMES.map((_, col) =>
    mean(perAction.map((row) => row[col]))
  );

  return {
    window_move_density: avg[0],
    approach_density_1s: avg[1],
    path_efficiency: avg[2],
    speed_cv: avg[3],
    deceleration_ratio: avg[4],
    angle_entropy: avg[5],
    dt_cv: avg[6],
    click_hold_log_ms: avg[7],
  };
}

export function extractKinematicSnapshot(
  events: readonly RawKinematicEvent[],
  diagonal = DEFAULT_VIEWPORT_DIAGONAL
): { features: KinematicFeatures; modality: ModalitySummary } {
  return {
    features: extractActionWindowFeatures(events, diagonal),
    modality: summarizeModality(events),
  };
}

export function featuresToVector(features: KinematicFeatures): number[] {
  return KINEMATIC_FEATURE_NAMES.map((name) => features[name]);
}

export class KinematicsCollector {
  private events: RawKinematicEvent[] = [];
  private ctrl?: AbortController;

  constructor(private clock: () => number = () => performance.now()) {}

  start(root: HTMLElement | Window = window) {
    if (this.ctrl) return;
    this.events = [];
    this.ctrl = new AbortController();
    const opts = { signal: this.ctrl.signal, passive: true };
    const normPointerType = (pt?: string): "mouse" | "touch" | "pen" =>
      pt === "touch" ? "touch" : pt === "pen" ? "pen" : "mouse";

    root.addEventListener(
      "pointermove",
      (e) => {
        const pe = e as PointerEvent;
        this.events.push({
          t: this.clock(),
          x: pe.clientX,
          y: pe.clientY,
          type: "mousemove",
          pointerType: normPointerType(pe.pointerType),
        });
      },
      opts
    );
    root.addEventListener(
      "pointerdown",
      (e) => {
        const pe = e as PointerEvent;
        this.events.push({
          t: this.clock(),
          x: pe.clientX,
          y: pe.clientY,
          type: "mousedown",
          pointerType: normPointerType(pe.pointerType),
        });
      },
      opts
    );
    root.addEventListener(
      "pointerup",
      (e) => {
        const pe = e as PointerEvent;
        this.events.push({
          t: this.clock(),
          x: pe.clientX,
          y: pe.clientY,
          type: "mouseup",
          pointerType: normPointerType(pe.pointerType),
        });
      },
      opts
    );
    root.addEventListener(
      "click",
      (e) => {
        const me = e as MouseEvent;
        this.events.push({
          t: this.clock(),
          x: me.clientX,
          y: me.clientY,
          type: "click",
          detail: me.detail,
        });
      },
      opts
    );
    root.addEventListener(
      "keydown",
      () => {
        this.events.push({ t: this.clock(), x: 0, y: 0, type: "keydown" });
      },
      opts
    );
  }

  stop() {
    this.ctrl?.abort();
    this.ctrl = undefined;
    this.events = [];
  }

  finish(viewportDiagonal?: number): KinematicFeatures {
    return this.finishWithModality(viewportDiagonal).features;
  }

  finishWithModality(viewportDiagonal?: number): { features: KinematicFeatures; modality: ModalitySummary } {
    const diag =
      viewportDiagonal ??
      (typeof window !== "undefined"
        ? Math.max(1, Math.hypot(window.innerWidth, window.innerHeight))
        : DEFAULT_VIEWPORT_DIAGONAL);
    const snapshot = extractKinematicSnapshot(this.events, diag);
    this.stop();
    return snapshot;
  }
}
