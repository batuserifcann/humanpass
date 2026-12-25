import { describe, expect, it } from "vitest";
import { recommend, type Recommendation } from "@/lib/risk/v2/decision";
import type { StudyTaskId } from "@/lib/study/contracts";

type Row = {
  name: string;
  task: StudyTaskId;
  state: "scored" | "insufficient" | "invalid";
  band: "low" | "medium" | "high" | null;
  corroborated: boolean;
  expected: Recommendation;
};

const cases: Row[] = [
  { name: "catalog_search low pass", task: "catalog_search", state: "scored", band: "low", corroborated: true, expected: "pass" },
  { name: "catalog_search medium pass", task: "catalog_search", state: "scored", band: "medium", corroborated: true, expected: "pass" },
  { name: "catalog_search high observe", task: "catalog_search", state: "scored", band: "high", corroborated: true, expected: "observe" },
  { name: "synthetic_form low pass", task: "synthetic_form", state: "scored", band: "low", corroborated: true, expected: "pass" },
  { name: "synthetic_form medium observe", task: "synthetic_form", state: "scored", band: "medium", corroborated: true, expected: "observe" },
  { name: "synthetic_form high verify", task: "synthetic_form", state: "scored", band: "high", corroborated: true, expected: "verify" },
  { name: "sample_vote low pass", task: "sample_vote", state: "scored", band: "low", corroborated: true, expected: "pass" },
  { name: "sample_vote medium verify", task: "sample_vote", state: "scored", band: "medium", corroborated: true, expected: "verify" },
  { name: "sample_vote high verify", task: "sample_vote", state: "scored", band: "high", corroborated: true, expected: "verify" },

  { name: "insufficient catalog_search verifies", task: "catalog_search", state: "insufficient", band: null, corroborated: true, expected: "verify" },
  { name: "insufficient synthetic_form verifies", task: "synthetic_form", state: "insufficient", band: null, corroborated: true, expected: "verify" },
  { name: "insufficient sample_vote verifies", task: "sample_vote", state: "insufficient", band: null, corroborated: true, expected: "verify" },

  { name: "invalid state is invalid", task: "catalog_search", state: "invalid", band: null, corroborated: true, expected: "invalid" },
  { name: "invalid state with band is invalid", task: "synthetic_form", state: "invalid", band: "low", corroborated: false, expected: "invalid" },
  { name: "scored without band is invalid", task: "sample_vote", state: "scored", band: null, corroborated: true, expected: "invalid" },
  { name: "insufficient with band is invalid", task: "synthetic_form", state: "insufficient", band: "high", corroborated: true, expected: "invalid" },

  { name: "single flag downgrades synthetic_form high verify", task: "synthetic_form", state: "scored", band: "high", corroborated: false, expected: "observe" },
  { name: "single flag downgrades sample_vote medium verify", task: "sample_vote", state: "scored", band: "medium", corroborated: false, expected: "observe" },
  { name: "single flag downgrades sample_vote high verify", task: "sample_vote", state: "scored", band: "high", corroborated: false, expected: "observe" },
  { name: "single flag keeps catalog_search low pass", task: "catalog_search", state: "scored", band: "low", corroborated: false, expected: "pass" },
  { name: "single flag keeps catalog_search medium pass", task: "catalog_search", state: "scored", band: "medium", corroborated: false, expected: "pass" },
  { name: "single flag keeps catalog_search high observe", task: "catalog_search", state: "scored", band: "high", corroborated: false, expected: "observe" },
  { name: "single flag keeps synthetic_form low pass", task: "synthetic_form", state: "scored", band: "low", corroborated: false, expected: "pass" },
  { name: "single flag keeps synthetic_form medium observe", task: "synthetic_form", state: "scored", band: "medium", corroborated: false, expected: "observe" },
  { name: "single flag insufficient still verifies", task: "catalog_search", state: "insufficient", band: null, corroborated: false, expected: "verify" },
];

describe("recommend", () => {
  it.each(cases)("$name", ({ task, state, band, corroborated, expected }) => {
    expect(recommend(task, state, band, corroborated)).toBe(expected);
  });
});
