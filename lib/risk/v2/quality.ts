import type { StudyTaskId } from "@/lib/study/contracts";
import type { QualityReason } from "@/lib/study/measurement-summary";

export const GROUPS = [
  "movement",
  "contact",
  "keyboard",
  "scroll",
  "timing",
  "sequence",
] as const;

export type Group = (typeof GROUPS)[number];

export type GroupFact = {
  status: QualityReason;
  n: number;
  source: string;
};

export type Facts = Readonly<Record<Group, GroupFact>>;

type QualityState = "eligible" | "insufficient" | "invalid";

type QualityResult = {
  state: QualityState;
  used: Group[];
  excluded: Partial<Record<Group, QualityReason | "dependent" | "invalid">>;
};

const MIN_N: Record<Group, number> = {
  movement: 2,
  contact: 1,
  keyboard: 2,
  scroll: 2,
  timing: 1,
  sequence: 2,
};

function minimumCount(task: StudyTaskId, group: Group): number {
  if (group === "contact" && task === "catalog_search") return 2;
  return MIN_N[group];
}

export function evaluateQuality(
  task: StudyTaskId,
  facts: Facts | null,
  integrity: "ok" | "invalid" = "ok",
): QualityResult {
  const used: Group[] = [];
  const excluded: Partial<Record<Group, QualityReason | "dependent" | "invalid">> = {};

  if (integrity === "invalid") {
    for (const group of GROUPS) excluded[group] = "invalid";
    return { state: "invalid", used, excluded };
  }

  if (facts === null) {
    for (const group of GROUPS) excluded[group] = "missing";
    return { state: "insufficient", used, excluded };
  }

  const sources = new Set<string>();
  let invalid = false;

  for (const group of GROUPS) {
    const fact = facts[group];
    if (fact == null) {
      excluded[group] = "invalid";
      invalid = true;
      continue;
    }

    if (fact.status !== "measured") {
      excluded[group] = fact.status;
      continue;
    }

    const source = typeof fact.source === "string" ? fact.source.trim() : "";
    if (!Number.isSafeInteger(fact.n) || fact.n <= 0 || source === "") {
      excluded[group] = "invalid";
      invalid = true;
      continue;
    }

    if (fact.n < minimumCount(task, group)) {
      excluded[group] = "insufficient";
      continue;
    }

    if (sources.has(source)) {
      excluded[group] = "dependent";
      continue;
    }

    sources.add(source);
    used.push(group);
  }

  if (invalid) return { state: "invalid", used: [], excluded };

  return {
    state: used.length >= 2 ? "eligible" : "insufficient",
    used,
    excluded,
  };
}
