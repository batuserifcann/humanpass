import { sourceDigest } from "@/research/measurement-matrix";
import { LAB_POLICY } from "@/lib/risk/v2/policy";
import { schedule } from "@/research/automation";
import { STUDY_TASKS } from "@/lib/study/contracts";
import { extraCases } from "@/research/risk-v2-matrix";

type Profile = (typeof extraCases)[number]["profile"];

const extraSignals: Record<Profile, string[]> = {
  mouse: ["motion"],
  keyboard: ["key"],
  pen: ["motion", "pen"],
  mouseKeys: ["motion", "key"],
  touch: ["press"],
  touchKeys: ["press", "key"],
};

const extraGroups: Record<Profile, number[]> = {
  mouse: [2, 6, 9, 11, 12],
  keyboard: [3, 6, 7, 9, 11, 12],
  pen: [2, 6, 9, 11, 12],
  mouseKeys: [5, 6, 9, 11, 12],
  touch: [4, 6, 9, 11, 12],
  touchKeys: [5, 6, 9, 11, 12],
};

export function riskPlan() {
  const baseVisits = schedule.map(({ family, seed }) => ({
    file: `${family}-${seed}.json`,
    profile: `base-${family}`,
    device: "desktop",
    groups: [1, 9, 11, 12],
    signals: ["packet"],
    timing: seed,
  }));
  const extraVisits = extraCases.map(({ profile, repeat, mobile, delay }) => ({
    file: `extra-${profile}-${repeat}.json`,
    profile,
    device: mobile ? "mobile-emulation" : "desktop",
    groups: [...extraGroups[profile]],
    signals: [...extraSignals[profile]],
    timing: delay,
  }));
  const visits = [...baseVisits, ...extraVisits];
  const rows: [string, string, string][] = [
    ["base four desktop families: semantic, keyboard, pointer, reactive", "base packets per task", "packet only signals across base four families"],
    ["mouse and pen extra profiles on desktop", "mouse and synthetic pen events", "mouse motion; pen synthetic motion+pen signals"],
    ["keyboard extra profile on desktop", "key events per task", "key signals present without motion"],
    ["mobile touch on mobile-emulation (+scroll supplemental test)", "touch press and supplemental scroll", "press signals; scroll supplemental test only"],
    ["mixed mouseKeys and touchKeys extra profiles", "combined keyboard and touch or motion events", "both constituent signals per task"],
    ["extra delays of 25, 50, 100, 160, 250 ms", "case timing delay and event timestamps", "expected signals observed at every delay"],
    ["isolated keyboard switch tested separately", "keyboard switch task completion", "keyboard switch works in isolation when tested separately"],
    ["unit tests only; no measurement visits", "unit tests dropping packets", "missing packets handled without fabricated signals"],
    ["all visits: within visit history ONLY", "single-visit history feature windows", "no cross-visit history used"],
    ["separate isolated tests of six verification kinds", "context, order, logic, interaction, accessible, math test results", "context, order, logic, interaction, accessible, and math each verified in isolation"],
    ["all visits under grant consent policy", "grant and consent state audit", "grant consent integrity preserved"],
    ["all visits performance overhead", "delay and resource samples", "delay and resource samples reported without policy budget"],
  ];
  const protocol = rows.map(([applicability, evidence, expected], index) => ({
    id: index + 1,
    tasks: STUDY_TASKS,
    applicability,
    evidence,
    expected,
  }));
  return {
    source: sourceDigest(),
    version: LAB_POLICY.version,
    policy: LAB_POLICY,
    schedule,
    extraCases,
    expectedVisits: 50,
    expectedTasks: 150,
    visits,
    protocol,
  };
}
