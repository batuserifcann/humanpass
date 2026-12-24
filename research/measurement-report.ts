export type MeasurementRow = {
  task: string;
  summary: {
    quality: Record<string, string>;
    sequence: { methods: string[]; transitions: number[] };
  };
  bytes: number;
};

export type TaskCoverage = {
  task: string;
  rows: number;
  quality: Record<string, number>;
  methodCounts: Record<string, number>;
  methods: number;
  bytes: number;
  transitions: number;
  errors: number;
  missing: number;
};

type Bucket = {
  rows: number;
  quality: Map<string, number>;
  methodCounts: Map<string, number>;
  methods: number;
  bytes: number;
  transitions: number;
  errors: number;
  missing: number;
};

export function coverage(rows: readonly MeasurementRow[]): TaskCoverage[] {
  const buckets = new Map<string, Bucket>();
  for (const row of rows) {
    let bucket = buckets.get(row.task);
    if (!bucket) {
      bucket = {
        rows: 0,
        quality: new Map<string, number>(),
        methodCounts: new Map<string, number>(),
        methods: 0,
        bytes: 0,
        transitions: 0,
        errors: 0,
        missing: 0,
      };
      buckets.set(row.task, bucket);
    }
    bucket.rows += 1;
    bucket.methods += row.summary.sequence.methods.length;
    bucket.bytes += row.bytes;
    bucket.transitions += row.summary.sequence.transitions.length;
    for (const method of row.summary.sequence.methods) {
      bucket.methodCounts.set(method, (bucket.methodCounts.get(method) ?? 0) + 1);
    }
    for (const [signal, state] of Object.entries(row.summary.quality)) {
      const key = `${signal}:${state}`;
      bucket.quality.set(key, (bucket.quality.get(key) ?? 0) + 1);
      const normalized = state.toLowerCase();
      if (normalized === "error") bucket.errors += 1;
      else if (normalized === "missing") bucket.missing += 1;
    }
  }

  return [...buckets.keys()].sort().map((task) => {
    const bucket = buckets.get(task) as Bucket;
    const quality: Record<string, number> = {};
    for (const state of [...bucket.quality.keys()].sort()) {
      quality[state] = bucket.quality.get(state) ?? 0;
    }
    const methodCounts: Record<string, number> = {};
    for (const method of [...bucket.methodCounts.keys()].sort()) {
      methodCounts[method] = bucket.methodCounts.get(method) ?? 0;
    }
    return {
      task,
      rows: bucket.rows,
      quality,
      methodCounts,
      methods: bucket.methods,
      bytes: bucket.bytes,
      transitions: bucket.transitions,
      errors: bucket.errors,
      missing: bucket.missing,
    };
  });
}
