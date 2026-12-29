import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

const ORIGIN = "http://127.0.0.1:3117";
const PAIR_COUNT = 6;
const KINDS = ["events", "measurements", "assess"] as const;
type PacketKind = (typeof KINDS)[number];

interface PacketTracker {
  bytes: Record<PacketKind, number[]>;
  statuses: Record<PacketKind, number[]>;
  requests: Record<PacketKind, number>;
  isIdle(): boolean;
  reset(): void;
}

interface ResourceMetric {
  count: number;
  durationMs: number;
}

interface ResourceMetrics {
  events: ResourceMetric;
  measurements: ResourceMetric;
  assess: ResourceMetric;
}

interface RunResult {
  elapsedMs: number;
  inputProcessingMs: number;
  resourceMs: Record<PacketKind, number>;
  packetCounts: Record<PacketKind, number>;
  bytes: Record<PacketKind, number>;
}

test.use({
  serviceWorkers: "block",
  viewport: { width: 1280, height: 800 },
  trace: "off",
  video: "off",
  screenshot: "off",
});

test.skip(({ isMobile }) => Boolean(isMobile), "Desktop only");
test.describe.configure({ mode: "serial" });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function packetKind(pathname: string): PacketKind | null {
  if (!pathname.startsWith("/api/research/")) return null;
  if (pathname.endsWith("/events")) return "events";
  if (pathname.endsWith("/measurements")) return "measurements";
  if (pathname.endsWith("/assess")) return "assess";
  return null;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const weight = position - lower;
  const low = sorted[lower] ?? 0;
  const high = sorted[upper] ?? 0;
  return low * (1 - weight) + high * weight;
}

function median(values: number[]): number {
  return round(quantile(values, 0.5));
}

function stats(values: number[]): { median: number; p95: number } {
  return { median: median(values), p95: round(quantile(values, 0.95)) };
}

function kindStats(runs: RunResult[], select: (run: RunResult) => Record<PacketKind, number>) {
  return {
    events: stats(runs.map((run) => select(run).events)),
    measurements: stats(runs.map((run) => select(run).measurements)),
    assess: stats(runs.map((run) => select(run).assess)),
  };
}

function conditionSummary(runs: RunResult[]) {
  return {
    durations: {
      elapsedMs: stats(runs.map((run) => run.elapsedMs)),
      inputProcessingMs: stats(runs.map((run) => run.inputProcessingMs)),
      resourceMs: kindStats(runs, (run) => run.resourceMs),
    },
    packetCounts: {
      events: median(runs.map((run) => run.packetCounts.events)),
      measurements: median(runs.map((run) => run.packetCounts.measurements)),
      assess: median(runs.map((run) => run.packetCounts.assess)),
    },
    bytes: kindStats(runs, (run) => run.bytes),
  };
}

function deltaSummary(values: number[]) {
  const mean = values.length === 0 ? 0 : sum(values) / values.length;
  return { ...stats(values), mean: round(mean) };
}

async function blockExternal(context: BrowserContext, external: string[]): Promise<void> {
  await context.route("**/*", async (route) => {
    const origin = new URL(route.request().url()).origin;
    if (origin === ORIGIN) {
      await route.continue();
    } else {
      external.push(origin);
      await route.abort();
    }
  });
}

async function overrideSessionMeasurements(page: Page, measurements: boolean): Promise<void> {
  await page.route(
    (url) => url.origin === ORIGIN && url.pathname === "/api/research/sessions",
    async (route) => {
      const response = await route.fetch();
      const body: unknown = await response.json();
      if (!isRecord(body)) throw new Error("Expected a JSON object from session creation");
      await route.fulfill({
        response,
        json: { ...body, measurements },
      });
    }
  );
}

function trackPackets(page: Page): PacketTracker {
  let inflight = 0;
  const bytes: Record<PacketKind, number[]> = { events: [], measurements: [], assess: [] };
  const statuses: Record<PacketKind, number[]> = { events: [], measurements: [], assess: [] };
  const requests: Record<PacketKind, number> = { events: 0, measurements: 0, assess: 0 };
  const isResearch = (url: string): boolean => new URL(url).pathname.startsWith("/api/research/");

  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/research/")) inflight += 1;
    if (request.method() !== "POST") return;
    const kind = packetKind(url.pathname);
    if (!kind) return;
    requests[kind] += 1;
    bytes[kind].push(request.postDataBuffer()?.byteLength ?? 0);
  });

  page.on("response", (response) => {
    if (response.request().method() !== "POST") return;
    const kind = packetKind(new URL(response.url()).pathname);
    if (kind) statuses[kind].push(response.status());
  });

  const done = (request: { url(): string }): void => {
    if (isResearch(request.url())) inflight -= 1;
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);

  return {
    bytes,
    statuses,
    requests,
    isIdle: () => inflight === 0,
    reset() {
      for (const kind of KINDS) {
        bytes[kind].length = 0;
        statuses[kind].length = 0;
        requests[kind] = 0;
      }
    },
  };
}

async function startCatalog(page: Page): Promise<void> {
  await page.goto(`${ORIGIN}/research`);
  const checkbox = page.getByRole("checkbox");
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  await page.getByRole("button", { name: "Consent and start" }).click();
  await expect(page.getByRole("heading", { name: "Find the product" })).toBeVisible();
}

function measureSyntheticPointerMoves(page: Page): Promise<number> {
  return page.evaluate(() => {
    const target = document.querySelector("main") ?? document.body;
    const start = performance.now();
    for (let index = 0; index < 80; index += 1) {
      target.dispatchEvent(
        new MouseEvent("pointermove", {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX: 120 + (index % 16) * 8,
          clientY: 140 + (index % 8) * 6,
        })
      );
    }
    return performance.now() - start;
  });
}

async function catalogTask(page: Page): Promise<{ elapsedMs: number; inputProcessingMs: number }> {
  const box = await page.getByRole("heading", { name: "Find the product" }).boundingBox();
  if (!box) throw new Error("Catalog heading is not visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  const startedAt = performance.now();
  await page.mouse.move(Math.max(8, x - 100), y, { steps: 8 });
  await page.mouse.move(x, y, { steps: 8 });
  const input = page.getByLabel("Product code");
  await input.click();
  await expect(input).toBeFocused();
  await input.pressSequentially("M42", { delay: 25 });
  await expect(input).toHaveValue("M42");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const result = page.getByRole("button", { name: "M42 · Ruled notebook" });
  await expect(result).toBeVisible();

  const inputProcessingMs = await measureSyntheticPointerMoves(page);
  await result.click();
  await page
    .getByRole("heading", { name: "Fill in the form", exact: true })
    .waitFor({ state: "visible", timeout: 15_000 });
  return { elapsedMs: performance.now() - startedAt, inputProcessingMs };
}

function readResourceMetrics(page: Page): Promise<ResourceMetrics> {
  return page.evaluate(() => {
    const result: ResourceMetrics = {
      events: { count: 0, durationMs: 0 },
      measurements: { count: 0, durationMs: 0 },
      assess: { count: 0, durationMs: 0 },
    };
    for (const entry of performance.getEntriesByType("resource")) {
      const url = new URL(entry.name);
      if (url.origin !== location.origin || !url.pathname.startsWith("/api/research/")) continue;
      const key: PacketKind | null = url.pathname.endsWith("/events")
        ? "events"
        : url.pathname.endsWith("/measurements")
          ? "measurements"
          : url.pathname.endsWith("/assess")
            ? "assess"
            : null;
      if (key) {
        result[key].count += 1;
        result[key].durationMs += entry.duration;
      }
    }
    return result;
  });
}

async function newIsolatedPage(
  browser: Browser,
  external: string[]
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: ORIGIN,
    viewport: { width: 1280, height: 800 },
    serviceWorkers: "block",
  });
  await blockExternal(context, external);
  const page = await context.newPage();
  return { context, page };
}

async function runOnce(browser: Browser, measurementsEnabled: boolean): Promise<RunResult> {
  const external: string[] = [];
  const { context, page } = await newIsolatedPage(browser, external);
  try {
    const tracker = trackPackets(page);
    await overrideSessionMeasurements(page, measurementsEnabled);
    await startCatalog(page);
    await expect.poll(() => tracker.isIdle(), { timeout: 10_000 }).toBe(true);
    tracker.reset();
    await page.evaluate(() => performance.clearResourceTimings());

    const timing = await catalogTask(page);
    const expectedMeasurements = measurementsEnabled ? 1 : 0;

    await expect
      .poll(
        async () => {
          const metrics = await readResourceMetrics(page);
          return [metrics.events.count, metrics.measurements.count, metrics.assess.count];
        },
        { timeout: 15_000 }
      )
      .toEqual([1, expectedMeasurements, 1]);
    await expect.poll(() => tracker.isIdle(), { timeout: 10_000 }).toBe(true);

    const resources = await readResourceMetrics(page);
    for (const kind of KINDS) {
      const expected = kind === "measurements" ? expectedMeasurements : 1;
      expect(tracker.requests[kind]).toBe(expected);
      expect(tracker.bytes[kind]).toHaveLength(expected);
      expect(tracker.statuses[kind]).toHaveLength(expected);
      expect(tracker.statuses[kind].every((status) => status >= 200 && status < 300)).toBe(true);
    }
    expect(external).toEqual([]);

    return {
      elapsedMs: timing.elapsedMs,
      inputProcessingMs: timing.inputProcessingMs,
      resourceMs: {
        events: resources.events.durationMs,
        measurements: resources.measurements.durationMs,
        assess: resources.assess.durationMs,
      },
      packetCounts: {
        events: resources.events.count,
        measurements: resources.measurements.count,
        assess: resources.assess.count,
      },
      bytes: {
        events: sum(tracker.bytes.events),
        measurements: sum(tracker.bytes.measurements),
        assess: sum(tracker.bytes.assess),
      },
    };
  } finally {
    await context.close();
  }
}

async function runV2Fault(browser: Browser, mode: "timeout" | "drop"): Promise<void> {
  const external: string[] = [];
  const failures: string[] = [];
  const handlerTasks: Promise<void>[] = [];
  const { context, page } = await newIsolatedPage(browser, external);
  try {
    const tracker = trackPackets(page);
    page.on("requestfailed", (request) => {
      if (request.method() === "POST" && packetKind(new URL(request.url()).pathname) === "measurements") {
        failures.push(request.failure()?.errorText ?? "unknown");
      }
    });
    await overrideSessionMeasurements(page, true);
    await page.route(
      (url) => url.origin === ORIGIN && packetKind(url.pathname) === "measurements",
      (route) => {
        const task = (async () => {
          if (route.request().method() !== "POST") {
            await route.continue();
            return;
          }
          if (mode === "timeout") {
            await new Promise<void>((resolve) => setTimeout(() => resolve(), 2_500));
            await route.abort("timedout").catch(() => undefined);
          } else {
            await route.abort("connectionreset").catch(() => undefined);
          }
        })();
        handlerTasks.push(task);
        return task;
      }
    );

    await startCatalog(page);
    await expect.poll(() => tracker.isIdle(), { timeout: 10_000 }).toBe(true);
    tracker.reset();
    failures.length = 0;

    await catalogTask(page);
    await Promise.allSettled(handlerTasks);
    await expect.poll(() => failures.length, { timeout: 10_000 }).toBe(1);
    await expect.poll(() => tracker.isIdle(), { timeout: 10_000 }).toBe(true);

    expect(tracker.requests.events).toBe(1);
    expect(tracker.requests.assess).toBe(1);
    expect(tracker.requests.measurements).toBe(1);
    for (const kind of ["events", "assess"] as const) {
      expect(tracker.statuses[kind]).toHaveLength(1);
      expect(tracker.statuses[kind].every((status) => status >= 200 && status < 300)).toBe(true);
    }
    await expect(page.getByRole("heading", { name: "Fill in the form", exact: true })).toBeVisible();
    expect(external).toEqual([]);
  } finally {
    await context.close();
  }
}

test("compares six counterbalanced catalog pairs with measurements off and on", async ({ browser }) => {
  test.setTimeout(180_000);
  const pairs: Array<{ on: RunResult; off: RunResult }> = [];

  for (let index = 0; index < PAIR_COUNT; index += 1) {
    const onFirst = index % 2 === 1;
    const first = await runOnce(browser, onFirst);
    const second = await runOnce(browser, !onFirst);
    pairs.push(onFirst ? { on: first, off: second } : { on: second, off: first });
  }

  const offRuns = pairs.map((pair) => pair.off);
  const onRuns = pairs.map((pair) => pair.on);
  const summary = {
    repetitions: PAIR_COUNT,
    pairs: PAIR_COUNT,
    runsPerCondition: PAIR_COUNT,
    totalRuns: pairs.length * 2,
    serverV2EnabledForBoth: true,
    versions: {
      events: 1,
      measurements: 2,
      browser: browser.version(),
    },
    conditions: {
      measurementsOff: conditionSummary(offRuns),
      measurementsOn: conditionSummary(onRuns),
    },
    pairedDelta: {
      direction: "measurementsOn - measurementsOff",
      elapsedMs: deltaSummary(pairs.map((pair) => pair.on.elapsedMs - pair.off.elapsedMs)),
      inputProcessingMs: deltaSummary(
        pairs.map((pair) => pair.on.inputProcessingMs - pair.off.inputProcessingMs)
      ),
    },
  };

  console.log(JSON.stringify(summary, null, 2));
});

test("keeps V1 single and reaches next heading after a delayed V2 timeout", async ({ browser }) => {
  test.setTimeout(60_000);
  await runV2Fault(browser, "timeout");
});

test("keeps V1 single and reaches next heading after a V2 network drop", async ({ browser }) => {
  test.setTimeout(60_000);
  await runV2Fault(browser, "drop");
});
