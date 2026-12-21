import type { BrowserEvent } from "./contracts";

export function browserFeatures(events: BrowserEvent[]) {
  const keys = events.flatMap((e) => (e.type === "key_interval" ? [e.intervalMs] : []));
  const pointer = events.flatMap((e) => (e.type === "pointer" ? [e.distance] : []));
  return {
    durationMs: events.find((e) => e.type === "task_complete")?.durationMs ?? null,
    clickCount: events.length ? events.filter((e) => e.type === "click").length : null,
    meanKeyIntervalMs: keys.length ? keys.reduce((a, b) => a + b, 0) / keys.length : null,
    pointerDistance: pointer.length ? pointer.reduce((a, b) => a + b, 0) : null,
    hiddenCount: events.length ? events.filter((e) => e.type === "visibility" && !e.visible).length : null,
    missingPointer: !pointer.length,
    missingKeys: !keys.length,
  };
}
