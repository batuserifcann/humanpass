import { expect, it, vi } from "vitest";
import { Collector } from "@/lib/study/browser-collector";

it("uses one set of listeners, limits samples across tasks and drops key contents", () => {
  const root = new EventTarget() as HTMLElement;
  vi.stubGlobal("window", Object.assign(new EventTarget(), { scrollY: 0 }));
  vi.stubGlobal("document", new EventTarget());
  let ms = 0;
  try {
    const c = new Collector("session", () => ms);
    expect(() => c.finish("op")).toThrow();
    c.start(root);
    c.start(root);
    for (ms of [0, 40]) {
      root.dispatchEvent(Object.assign(new Event("keydown"), { key: "private" }));
      c.record({ type: "scroll", delta: 1 });
    }
    const batch = c.finish("op")[0];
    expect(batch.events.map((e) => e.type)).toEqual(["scroll", "key_interval", "task_complete"]);
    expect(JSON.stringify(batch)).not.toContain("private");
    c.start(root);
    c.record({ type: "scroll", delta: 1 });
    expect(c.finish("next")[0].events[0]).toMatchObject({ seq: 4, type: "task_complete" });
    c.start(root);
    window.dispatchEvent(new Event("pagehide"));
    expect(() => c.finish("next")).toThrow();
  } finally {
    vi.unstubAllGlobals();
  }
});
