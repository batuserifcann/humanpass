import type { Challenge } from "@/lib/risk/v2/challenges";
import type { Mark, Measurement, Method } from "@/lib/study/measurement-contract";

type Scenario = { profile: string; comparator: boolean; failAt: number | null; retryAt: number | null };

export const scenarios: Scenario[] = [
  ...Array.from({ length: 5 }, (_, rep) =>
    ["touch", "pen", "keyboard", "fast", "slow", "math"].map((profile) => ({
      profile,
      comparator: profile === "math",
      failAt: null,
      retryAt: profile === "touch" && rep === 1 ? 1 : null,
    }))
  ).flat(),
  ...[0, 1, 2].map((failAt) => ({ profile: "touch", comparator: false, failAt, retryAt: null })),
];

const mark = (kind: Mark["kind"], method: Method, at: number): Mark => ({ at, kind, method });

export function makePacket(profile: string, operationId: string): Measurement {
  let durationMs = 500;
  let marks: Mark[];
  if (profile === "keyboard") {
    marks = [
      mark("cue", "unknown", 0),
      mark("key", "keyboard", 10),
      mark("key", "keyboard", 20),
      mark("key", "keyboard", 30),
    ];
  } else if (profile === "fast") {
    marks = [
      mark("cue", "unknown", 0),
      mark("press", "mouse", 10),
      mark("release", "mouse", 20),
      mark("press", "mouse", 30),
      mark("release", "mouse", 40),
    ];
  } else if (profile === "slow") {
    durationMs = 1000;
    marks = [
      mark("cue", "unknown", 0),
      mark("press", "mouse", 300),
      mark("release", "mouse", 420),
      mark("press", "mouse", 700),
      mark("release", "mouse", 820),
    ];
  } else {
    const method: Method = profile === "pen" ? "pen" : "touch";
    marks = [
      mark("cue", "unknown", 0),
      mark("press", method, 10),
      mark("release", method, 20),
      mark("activate", method, 30),
    ];
  }
  return { version: 2, operationId, durationMs, buckets: [], marks };
}

export function solve(question: Challenge["question"]): string[] {
  if (question.kind === "order") {
    return [...question.options].sort((a, b) => a.localeCompare(b, "tr")).slice(0, question.count);
  }
  if (question.kind === "logic" || question.kind === "math") {
    const [a = 0, b = 0] = (question.prompt.match(/\d+/g) ?? []).map(Number);
    return [String(question.kind === "math" ? a + b : a + 1)];
  }
  return question.options.filter((option) => question.prompt.includes(option)).slice(0, question.count);
}
