import type { MeasurementRow } from "@/research/measurement-report";

const SIGNALS = ["keyboard", "motion", "acceleration", "touch", "scroll", "reaction"] as const;

export type Breakdown = {
  task: string;
  scenario: string;
  expected: number;
  observed: number;
  quality: Record<string, Record<string, number>>;
  methods: Record<string, number>;
};

type Row = {
  task: string;
  scenario: string;
  summary: MeasurementRow["summary"];
};

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function bump(counts: Map<string, number>, key: string, by = 1) {
  counts.set(key, (counts.get(key) ?? 0) + by);
}

function sortedRecord(counts: Map<string, number>): Record<string, number> {
  return Object.fromEntries([...counts.entries()].sort(([a], [b]) => compare(a, b)));
}

export function breakdown(
  rows: readonly Row[],
  plan: readonly { task: string; scenario: string }[]
): Breakdown[] {
  const cells = new Map<string, { task: string; scenario: string; planned: number; rows: Row[] }>();
  const getCell = (task: string, scenario: string) => {
    const key = JSON.stringify([task, scenario]);
    let cell = cells.get(key);
    if (!cell) {
      cell = { task, scenario, planned: 0, rows: [] };
      cells.set(key, cell);
    }
    return cell;
  };
  for (const p of plan) getCell(p.task, p.scenario).planned += 1;
  for (const r of rows) getCell(r.task, r.scenario).rows.push(r);

  return [...cells.values()]
    .sort((a, b) => compare(a.task, b.task) || compare(a.scenario, b.scenario))
    .map((cell) => {
      const buckets = SIGNALS.map((signal) => ({ signal, counts: new Map<string, number>() }));
      const methods = new Map<string, number>();
      for (const row of cell.rows) {
        for (const b of buckets) bump(b.counts, row.summary.quality[b.signal] || "missing");
        const known = row.summary.sequence.methods.filter((m) => m && m !== "unknown");
        for (const method of known.length > 0 ? known : ["unknown"]) bump(methods, method);
      }
      const missingRows = Math.max(0, cell.planned - cell.rows.length);
      const quality: Record<string, Record<string, number>> = {};
      for (const b of [...buckets].sort((a, b) => compare(a.signal, b.signal))) {
        if (missingRows > 0) bump(b.counts, "missing", missingRows);
        quality[b.signal] = sortedRecord(b.counts);
      }
      return {
        task: cell.task,
        scenario: cell.scenario,
        expected: cell.planned,
        observed: cell.rows.length,
        quality,
        methods: sortedRecord(methods),
      };
    });
}
