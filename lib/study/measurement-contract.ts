export type Method = "mouse" | "touch" | "pen" | "keyboard" | "unknown";

export interface Mark {
  at: number;
  kind:
    | "input"
    | "press"
    | "release"
    | "cancel"
    | "key"
    | "repeat"
    | "bulk"
    | "activate"
    | "blur"
    | "focus"
    | "hidden"
    | "visible"
    | "cue";
  method: Method;
}

export interface Bucket {
  at: number;
  ms: number;
  path: number;
  moves: number;
  turns: number;
  scroll: number;
  travel: number;
  scrolls: number;
  drag: number;
  scrollTurns?: number;
  scrollFirstMs?: number;
  scrollLastMs?: number;
  dragMs?: number;
}

export interface Measurement {
  version: 2;
  operationId: string;
  durationMs: number;
  buckets: Bucket[];
  marks: Mark[];
}

const BUCKET_MS = 100;
const MAX_DURATION_MS = 1_800_000;
const MAX_METRIC = 1_000_000;
const METHODS: readonly Method[] = ["mouse", "touch", "pen", "keyboard", "unknown"];
const KINDS: readonly Mark["kind"][] = [
  "input",
  "press",
  "release",
  "cancel",
  "key",
  "repeat",
  "bulk",
  "activate",
  "blur",
  "focus",
  "hidden",
  "visible",
  "cue",
];
const MEASUREMENT_KEYS = ["version", "operationId", "durationMs", "buckets", "marks"] as const;
const BUCKET_KEYS = ["at", "ms", "path", "moves", "turns", "scroll", "travel", "scrolls", "drag"] as const;
const BUCKET_OPTIONAL_KEYS = ["scrollTurns", "scrollFirstMs", "scrollLastMs", "dragMs"] as const;
const SCROLL_FIELDS = ["scrollTurns", "scrollFirstMs", "scrollLastMs"] as const;
const MARK_KEYS = ["at", "kind", "method"] as const;

function exactKeys(v: object, keys: readonly string[], optional: readonly string[] = []): boolean {
  const own = Object.keys(v);
  return (
    own.every((k) => keys.includes(k) || optional.includes(k)) &&
    keys.every((k) => Object.prototype.hasOwnProperty.call(v, k))
  );
}

function isInt(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n);
}

function nonNeg(n: unknown): n is number {
  return isInt(n) && n >= 0;
}

function isCount(n: unknown): n is number {
  return nonNeg(n) && n <= MAX_METRIC;
}

function nonNegFloat(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= MAX_METRIC;
}

function signedFloat(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= MAX_METRIC;
}

function isBucket(v: unknown, durationMs: number, prevAt: number): v is Bucket {
  if (typeof v !== "object" || v === null || !exactKeys(v, BUCKET_KEYS, BUCKET_OPTIONAL_KEYS)) {
    return false;
  }
  const b = v as Bucket;
  const present = SCROLL_FIELDS.filter((k) => Object.prototype.hasOwnProperty.call(b, k)).length;
  if (present !== 0 && present !== SCROLL_FIELDS.length) return false;
  const first = b.scrollFirstMs;
  const last = b.scrollLastMs;
  const dragMs = b.dragMs;
  return (
    isInt(b.at) &&
    b.at > prevAt &&
    b.at % BUCKET_MS === 0 &&
    b.at < durationMs &&
    b.ms === Math.min(BUCKET_MS, durationMs - b.at) &&
    nonNegFloat(b.path) &&
    nonNegFloat(b.drag) &&
    nonNegFloat(b.travel) &&
    signedFloat(b.scroll) &&
    isCount(b.moves) &&
    isCount(b.turns) &&
    isCount(b.scrolls) &&
    (b.moves !== 0 || b.path === 0) &&
    (b.scrolls !== 0 || (b.travel === 0 && b.scroll === 0)) &&
    b.turns <= b.moves &&
    b.drag <= b.path &&
    Math.abs(b.scroll) <= b.travel &&
    (present === 0 ||
      (isCount(b.scrollTurns) &&
        b.scrollTurns <= b.scrolls &&
        nonNeg(first) &&
        first >= b.at &&
        nonNeg(last) &&
        last <= b.at + b.ms &&
        first <= last)) &&
    (dragMs === undefined || (isCount(dragMs) && dragMs <= b.ms))
  );
}

function isMark(v: unknown, durationMs: number, prevAt: number): v is Mark {
  if (typeof v !== "object" || v === null || !exactKeys(v, MARK_KEYS)) return false;
  const mk = v as Mark;
  return (
    isInt(mk.at) &&
    mk.at >= 0 &&
    mk.at <= durationMs &&
    mk.at >= prevAt &&
    KINDS.includes(mk.kind) &&
    METHODS.includes(mk.method)
  );
}

export function validMeasurement(v: unknown): v is Measurement {
  if (typeof v !== "object" || v === null || !exactKeys(v, MEASUREMENT_KEYS)) return false;
  const m = v as Measurement;
  if (m.version !== 2) return false;
  if (typeof m.operationId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(m.operationId)) return false;
  if (!nonNeg(m.durationMs) || m.durationMs > MAX_DURATION_MS) return false;
  if (!Array.isArray(m.buckets) || !Array.isArray(m.marks)) return false;
  let prevBucketAt = -1;
  for (const b of m.buckets) {
    if (!isBucket(b, m.durationMs, prevBucketAt)) return false;
    prevBucketAt = b.at;
  }
  let prevMarkAt = 0;
  for (const mk of m.marks) {
    if (!isMark(mk, m.durationMs, prevMarkAt)) return false;
    prevMarkAt = mk.at;
  }
  return true;
}
