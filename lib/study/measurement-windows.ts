import type { Bucket } from "@/lib/study/measurement-contract";

const WIDTH = 100;
const FIELDS = ["path", "moves", "turns", "scroll", "travel", "scrolls", "drag"] as const;

function emptyBucket(at: number): Bucket {
  return { at, ms: WIDTH, path: 0, moves: 0, turns: 0, scroll: 0, travel: 0, scrolls: 0, drag: 0 };
}

export class Windows {
  private buckets = new Map<number, Bucket>();
  private scrollDir = 0;

  get(at: number): Bucket {
    const start = Math.max(0, Math.floor(at / WIDTH)) * WIDTH;
    let bucket = this.buckets.get(start);
    if (!bucket) {
      bucket = emptyBucket(start);
      this.buckets.set(start, bucket);
    }
    return bucket;
  }

  scroll(at: number, delta: number): void {
    if (!Number.isFinite(delta) || delta === 0) return;
    const b = this.get(at);
    const dir = Math.sign(delta);
    b.scroll += delta;
    b.travel += Math.abs(delta);
    b.scrolls += 1;
    b.scrollTurns = (b.scrollTurns ?? 0) + (this.scrollDir !== 0 && this.scrollDir !== dir ? 1 : 0);
    b.scrollFirstMs = b.scrollFirstMs === undefined ? at : Math.min(b.scrollFirstMs, at);
    b.scrollLastMs = b.scrollLastMs === undefined ? at : Math.max(b.scrollLastMs, at);
    this.scrollDir = dir;
  }

  finish(durationMs: number): Bucket[] {
    if (durationMs <= 0) return [];
    const out = new Map<number, Bucket>();
    for (const bucket of this.buckets.values()) {
      if (bucket.at < durationMs) {
        out.set(bucket.at, { ...bucket, ms: Math.min(WIDTH, durationMs - bucket.at) });
      }
    }
    if (durationMs % WIDTH === 0) {
      const boundary = this.buckets.get(durationMs);
      if (boundary) {
        const at = durationMs - WIDTH;
        const base = out.get(at) ?? emptyBucket(at);
        const merged = { ...base };
        for (const f of FIELDS) merged[f] += boundary[f];
        if (base.dragMs !== undefined || boundary.dragMs !== undefined) {
          merged.dragMs = (base.dragMs ?? 0) + (boundary.dragMs ?? 0);
        }
        if (base.scrollFirstMs !== undefined || boundary.scrollFirstMs !== undefined) {
          merged.scrollTurns = (base.scrollTurns ?? 0) + (boundary.scrollTurns ?? 0);
          merged.scrollFirstMs = Math.min(base.scrollFirstMs ?? Infinity, boundary.scrollFirstMs ?? Infinity);
          merged.scrollLastMs = Math.max(base.scrollLastMs ?? -Infinity, boundary.scrollLastMs ?? -Infinity);
        }
        out.set(at, merged);
      }
    }
    return [...out.values()].sort((a, b) => a.at - b.at);
  }
}
