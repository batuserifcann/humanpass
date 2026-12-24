import type { Mark, Measurement, Method } from "@/lib/study/measurement-contract";
import { Motion } from "@/lib/study/measurement-motion";
import { scroll } from "@/lib/study/measurement-scroll";
import { Windows } from "@/lib/study/measurement-windows";

type Kind = Mark["kind"];

function pointerMethod(e: PointerEvent): Method {
  return e.pointerType === "mouse" || e.pointerType === "touch" || e.pointerType === "pen"
    ? e.pointerType
    : "unknown";
}

export class MeasurementCollector {
  private windows = new Windows();
  private motion = new Motion(this.windows);
  private marks: Mark[] = [{ at: 0, kind: "cue", method: "unknown" }];
  private method: Method = "unknown";
  private pressed = false;
  private pos: { x: number; y: number } | null = null;
  private key = false;
  private scrollY = window.scrollY;

  constructor(
    root: HTMLElement,
    private clock: () => number,
    signal: AbortSignal
  ) {
    const opts: AddEventListenerOptions = { signal, passive: true, capture: true };
    root.addEventListener(
      "pointerdown",
      (e) => {
        if (e.isPrimary === false) return;
        this.method = pointerMethod(e);
        this.pressed = true;
        this.pos = { x: e.clientX, y: e.clientY };
        this.motion.reset(this.clock());
        this.mark("press");
      },
      opts
    );
    root.addEventListener(
      "pointermove",
      (e) => {
        if (e.isPrimary === false) return;
        const m = pointerMethod(e);
        if (m !== this.method) {
          this.pos = null;
          this.motion.reset();
          this.method = m;
          this.mark("input");
        }
        if (this.pos) {
          const d = Math.hypot(window.innerWidth, window.innerHeight) || 1;
          this.motion.move(
            this.clock(),
            (e.clientX - this.pos.x) / d,
            (e.clientY - this.pos.y) / d,
            this.pressed
          );
        }
        this.pos = { x: e.clientX, y: e.clientY };
      },
      opts
    );
    const release = (kind: "release" | "cancel") => (e: PointerEvent) => {
      if (e.isPrimary === false) return;
      this.pressed = false;
      this.pos = null;
      this.motion.reset();
      this.method = pointerMethod(e);
      this.mark(kind);
    };
    root.addEventListener("pointerup", release("release"), opts);
    root.addEventListener("pointercancel", release("cancel"), opts);
    root.addEventListener(
      "pointerleave",
      (e) => {
        if (e.isPrimary === false) return;
        this.pressed = false;
        this.pos = null;
        this.motion.reset();
      },
      { ...opts, capture: false }
    );
    root.addEventListener(
      "keydown",
      (e) => {
        this.key = true;
        this.method = "keyboard";
        this.mark(e.repeat ? "repeat" : "key");
      },
      opts
    );
    root.addEventListener(
      "keyup",
      () => {
        this.key = false;
      },
      opts
    );
    root.addEventListener(
      "input",
      (e) => {
        const ie = e as InputEvent;
        const bulk =
          !this.key &&
          (ie.inputType === "insertFromPaste" ||
            (typeof ie.inputType === "string" &&
              ie.inputType.startsWith("insert") &&
              (ie.data?.length ?? 0) > 1));
        if (bulk) this.method = "unknown";
        this.mark(bulk ? "bulk" : "input", this.key ? "keyboard" : "unknown");
        this.key = false;
      },
      opts
    );
    const reset = () => {
      this.pressed = false;
      this.key = false;
      this.pos = null;
      this.motion.reset();
    };
    window.addEventListener(
      "blur",
      () => {
        reset();
        this.mark("blur");
      },
      { ...opts, capture: false }
    );
    window.addEventListener("focus", () => this.mark("focus"), { ...opts, capture: false });
    window.addEventListener(
      "scroll",
      () => {
        const y = window.scrollY;
        scroll(this.windows, this.clock(), (y - this.scrollY) / (window.innerHeight || 1));
        this.scrollY = y;
      },
      opts
    );
    document.addEventListener(
      "visibilitychange",
      () => {
        const hidden = document.visibilityState === "hidden";
        if (hidden) reset();
        this.mark(hidden ? "hidden" : "visible");
      },
      opts
    );
  }

  activate(): void {
    this.mark("activate");
  }

  finish(operationId: string, durationMs: number): Measurement {
    return {
      version: 2,
      operationId,
      durationMs,
      buckets: this.windows.finish(durationMs),
      marks: this.marks,
    };
  }

  private mark(kind: Kind, method: Method = this.method): void {
    this.marks.push({ at: this.clock(), kind, method });
  }
}
