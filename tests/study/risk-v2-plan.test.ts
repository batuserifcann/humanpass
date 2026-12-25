import { describe, expect, it } from "vitest";
import { LAB_POLICY } from "@/lib/risk/v2/policy";
import { STUDY_TASKS } from "@/lib/study/contracts";
import { schedule } from "@/research/automation";
import { sourceDigest } from "@/research/measurement-matrix";
import { extraCases } from "@/research/risk-v2-matrix";
import { riskPlan } from "@/research/risk-v2-plan";

describe("riskPlan", () => {
  it("returns wired totals and twelve ordered protocol entries", () => {
    const plan = riskPlan();
    expect(plan.source).toBe(sourceDigest());
    expect(plan.version).toBe(LAB_POLICY.version);
    expect(plan.policy).toEqual(LAB_POLICY);
    expect(plan.schedule).toEqual(schedule);
    expect(plan.extraCases).toEqual(extraCases);
    expect(plan.expectedVisits).toBe(50);
    expect(plan.expectedTasks).toBe(150);
    expect(plan.schedule).toHaveLength(20);
    expect(plan.extraCases).toHaveLength(30);
    expect(plan.visits).toHaveLength(plan.expectedVisits);
    expect(plan.protocol.map((entry) => entry.id)).toEqual(
      Array.from({ length: 12 }, (_, index) => index + 1),
    );
    for (const entry of plan.protocol) {
      expect(entry.tasks).toBe(STUDY_TASKS);
      expect(Object.keys(entry).sort()).toEqual([
        "applicability",
        "evidence",
        "expected",
        "id",
        "tasks",
      ]);
    }
  });

  it("has unique files and ordered base then extra visits", () => {
    const { visits } = riskPlan();
    expect(new Set(visits.map((visit) => visit.file)).size).toBe(visits.length);
    const base = visits.slice(0, schedule.length);
    const extras = visits.slice(schedule.length);
    expect(base.map((visit) => visit.file)).toEqual(
      schedule.map(({ family, seed }) => `${family}-${seed}.json`),
    );
    expect(base.map((visit) => visit.profile)).toEqual(
      schedule.map(({ family }) => `base-${family}`),
    );
    expect(base.map((visit) => visit.timing)).toEqual(
      schedule.map(({ seed }) => seed),
    );
    expect(extras.map((visit) => visit.file)).toEqual(
      extraCases.map(({ profile, repeat }) => `extra-${profile}-${repeat}.json`),
    );
    expect(extras.map((visit) => visit.profile)).toEqual(
      extraCases.map(({ profile }) => profile),
    );
    expect(extras.map((visit) => visit.timing)).toEqual(
      extraCases.map(({ delay }) => delay),
    );
  });

  it("assigns device counts and numeric protocol groups only", () => {
    const { visits } = riskPlan();
    expect(visits.filter((visit) => visit.device === "desktop")).toHaveLength(40);
    expect(visits.filter((visit) => visit.device === "mobile-emulation")).toHaveLength(10);
    for (const visit of visits) {
      expect(Object.keys(visit).sort()).toEqual([
        "device",
        "file",
        "groups",
        "profile",
        "signals",
        "timing",
      ]);
      expect(visit.groups.every((id) => Number.isInteger(id) && id >= 1 && id <= 12)).toBe(true);
      expect(visit.groups).not.toContain(8);
      expect(visit.signals.length).toBeGreaterThan(0);
    }
  });

  it("is deterministic across calls", () => {
    const first = riskPlan();
    expect(riskPlan()).toEqual(first);
    expect(JSON.stringify(riskPlan())).toBe(JSON.stringify(first));
  });
});
