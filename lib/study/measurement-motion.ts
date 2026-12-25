import type { Windows } from "@/lib/study/measurement-windows";

export class Motion {
  private prev: { dx: number; dy: number } | null = null;
  private lastAt: number | null = null;

  constructor(private w: Windows) {}

  move(at: number, dx: number, dy: number, held: boolean): void {
    const start = this.lastAt;
    if (start !== null && held && at > start) {
      let from = start;
      while (from < at) {
        const to = Math.min(at, (Math.floor(from / 100) + 1) * 100);
        const b = this.w.get(from);
        b.dragMs = (b.dragMs ?? 0) + (to - from);
        from = to;
      }
    }
    this.lastAt = at;
    if (dx === 0 && dy === 0) return;
    const d = Math.hypot(dx, dy);
    const b = this.w.get(at);
    b.path += d;
    b.moves += 1;
    if (this.prev && this.prev.dx * dx + this.prev.dy * dy <= 0) b.turns += 1;
    if (held) b.drag += d;
    this.prev = { dx, dy };
  }

  reset(at?: number): void {
    this.prev = null;
    this.lastAt = at ?? null;
  }
}
