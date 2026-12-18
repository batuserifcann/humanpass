import { describe, expect, it } from "vitest";
import { humanSlice, pilotReport } from "@/research/visit-report";
import { batches, observations, session } from "../fixtures/study.synthetic";

function sample(studySessionId: string) {
  return {
    session: { ...session, studySessionId },
    batches: batches.map(b => ({ ...b, studySessionId })),
    observations: observations.map(r => ({ ...r, studySessionId })),
  };
}
const visit = sample("visit-A");
const manifest = {
  studySessionId: "visit-A", participantCode: "synthetic-person", visitDay: 1,
  consentActive: true, evidenceRef: "synthetic-attestation",
};
describe("P07A / P08A · offline reports", () => {
  it("keeps absent measurements distinct from zero", () => {
    expect(pilotReport([])).toMatchObject({ visits: 0, visitOrder: null, batchValidity: null, completion: null });
    expect(pilotReport([{ ...visit, batches: [], observations: [] }])).toMatchObject({
      visits: 1, visitOrder: 0, batchValidity: null, expectedTasks: 3, completion: 0,
    });
  });

  it("counts malformed receipts, unknown fields and wrong request kinds without echoing input", () => {
    for (const row of [null, { ...visit.observations[1], ip: "forbidden" },
      { ...visit.observations[1], request: "unknown" }]) {
      const observations = [visit.observations[0], row, ...visit.observations.slice(2)];
      const report = pilotReport([{ ...visit, observations }]);
      expect(report).toMatchObject({ errorVisits: { bad_observation: 1 }, orderedVisits: 0 });
      expect(JSON.stringify(report)).not.toContain("forbidden");
    }
    const invalid = { ...visit, session: { ...visit.session, origin: "human" } };
    expect(pilotReport([invalid]).errorVisits).toEqual({ bad_session: 1 });
  });

  it("applies the sampling limit to each stream across batches", () => {
    const first = { ...visit.batches[0], events: [
      ...batches[0].events.slice(0, 2), { type: "pointer", seq: 3, elapsedMs: 1230, distance: 0.1 }, batches[0].events[3],
    ] };
    const extra = { ...visit.batches[1], events: [
      { type: "pointer", seq: 5, elapsedMs: 1250, distance: 0.1 }, ...batches[1].events.slice(1),
    ] };
    const report = pilotReport([{ ...visit, batches: [first, extra, visit.batches[2]] }]);
    expect(report.errorVisits).toEqual({ sample_rate: 1 });
    expect(report.fullyCompletedVisits).toBe(0);
  });

  it("keeps repeat visits and partial visits without inflating person or day counts", () => {
    const visits = [visit, sample("visit-B"), sample("visit-C"), { ...sample("visit-D"), batches: [] }];
    const rows = visits.map((v, index) => ({ ...manifest, studySessionId: v.session.studySessionId,
      participantCode: index === 3 ? "second-person" : manifest.participantCode, visitDay: index < 2 ? 1 : 2 }));
    const report = humanSlice(visits, rows.reverse());
    expect(report).toMatchObject({ visits: 4, participants: 2, twoCompleteDays: 1,
      distinctCompleteDays: 2, tasksOnCompleteDays: 6, completedTasks: 9, expectedTasks: 12 });
    for (const id of Object.values(manifest).filter(v => typeof v === "string")) {
      expect(JSON.stringify(report)).not.toContain(id);
    }
  });

  it("rejects mismatched, duplicated and non-consenting records", () => {
    for (const patch of [{ consentActive: false }, { studySessionId: "unknown" }, { evidenceRef: "" },
      { visitDay: 3 }, { name: "invalid" }]) {
      expect(() => humanSlice([visit], [{ ...manifest, ...patch }])).toThrow("INVALID_VISIT_MANIFEST");
    }
    expect(() => humanSlice([visit, sample("visit-B")], [manifest, manifest])).toThrow();
    expect(() => humanSlice([visit], [])).toThrow();
    expect(() => pilotReport([visit, visit])).toThrow();
    expect(() => pilotReport([{ ...visit, participantCode: "invalid" }])).toThrow();
  });
});
