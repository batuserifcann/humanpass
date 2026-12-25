import { describe, expect, it } from "vitest";
import { sequenceStats } from "@/lib/study/measurement-sequence";
import type { Mark, Method } from "@/lib/study/measurement-contract";

const mk = (at: number, kind: Mark["kind"], method: Method = "unknown"): Mark => ({ at, kind, method });

describe("sequenceStats", () => {
  it("tracks ordered methods and transition gaps for mouse-key-mouse", () => {
    const s = sequenceStats(
      [
        mk(10, "cue"),
        mk(100, "press", "mouse"),
        mk(130, "release", "mouse"),
        mk(140, "input", "mouse"),
        mk(220, "key", "keyboard"),
        mk(250, "key", "keyboard"),
        mk(400, "press", "mouse"),
        mk(420, "release", "mouse"),
      ],
      1000
    );
    expect(s.methods).toEqual(["mouse", "keyboard", "mouse"]);
    expect(s.transitions).toEqual([80, 150]);
    expect(s.reactionMs).toBe(90);
    expect(s.hiddenMs).toBe(0);
    expect(s.blurMs).toBe(0);
  });

  it("resets inference on blur/hidden/cancel and sums intervals separately", () => {
    const s = sequenceStats(
      [
        mk(50, "press", "mouse"),
        mk(100, "hidden"),
        mk(150, "visible"),
        mk(200, "key", "keyboard"),
        mk(250, "blur"),
        mk(300, "focus"),
        mk(350, "press", "mouse"),
        mk(400, "cancel"),
        mk(450, "key", "keyboard"),
        mk(500, "press", "touch"),
        mk(550, "hidden"),
        mk(560, "blur"),
      ],
      600
    );
    expect(s.transitions).toEqual([50]);
    expect(s.methods).toEqual(["mouse", "keyboard", "mouse", "keyboard", "touch"]);
    expect(s.hiddenMs).toBe(100);
    expect(s.blurMs).toBe(90);
    expect(s.reactionMs).toBeNull();
  });

  it("breaks inference on unknown input without emitting unknown methods", () => {
    const s = sequenceStats(
      [
        mk(100, "press", "mouse"),
        mk(150, "input", "unknown"),
        mk(200, "key", "keyboard"),
        mk(300, "press", "mouse"),
      ],
      500
    );
    expect(s.methods).toEqual(["mouse", "keyboard", "mouse"]);
    expect(s.transitions).toEqual([100]);
  });

  it("ignores unknown activation for transitions without breaking inference", () => {
    const s = sequenceStats(
      [
        mk(100, "press", "mouse"),
        mk(150, "activate", "unknown"),
        mk(200, "key", "keyboard"),
        mk(260, "activate", "mouse"),
        mk(300, "activate", "unknown"),
        mk(400, "press", "touch"),
      ],
      500
    );
    expect(s.methods).toEqual(["mouse", "keyboard", "mouse", "touch"]);
    expect(s.transitions).toEqual([50, 60, 100]);
  });

  it("measures reaction from first cue to first response or returns null", () => {
    expect(sequenceStats([], 100).reactionMs).toBeNull();
    expect(sequenceStats([mk(10, "cue"), mk(20, "blur"), mk(30, "release")], 100).reactionMs).toBeNull();
    expect(
      sequenceStats(
        [mk(5, "key", "keyboard"), mk(10, "cue"), mk(20, "cue"), mk(25, "release"), mk(40, "activate")],
        100
      ).reactionMs
    ).toBe(30);
  });
});
