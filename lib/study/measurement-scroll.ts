import type { Windows } from "@/lib/study/measurement-windows";

export function scroll(w: Windows, at: number, delta: number): void {
  w.scroll(at, delta);
}
