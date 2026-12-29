import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { validMeasurement, type Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";

const MEASUREMENTS_PATH = "/api/research/measurements";

type Modality = "touch" | "keyboard" | "mouse";

function localhostOrigin(baseURL: string | undefined): string {
  if (!baseURL) throw new Error("baseURL is required");
  const url = new URL(baseURL);
  if (url.origin !== "http://127.0.0.1:3117") {
    throw new Error(`Expected strict localhost origin, got ${url.origin}`);
  }
  return url.origin;
}

function isMeasurementRequest(method: string, url: string): boolean {
  return method === "POST" && new URL(url).pathname === MEASUREMENTS_PATH;
}

async function beginRehearsal(page: Page, origin: string): Promise<Locator> {
  await page.goto("/research");
  expect(new URL(page.url()).origin).toBe(origin);
  const rehearsal = page.getByRole("checkbox").first();
  await rehearsal.click();
  await expect(rehearsal).toBeChecked();
  await page
    .getByRole("button", { name: /consent|begin|start/i })
    .first()
    .click();
  const input = page.getByLabel(/Product code/i).first();
  await expect(input).toBeVisible();
  return input;
}

async function finishMeasurement(
  page: Page,
  origin: string,
  finish: () => Promise<void>
): Promise<Measurement> {
  const matches = (method: string, url: string) =>
    new URL(url).origin === origin && isMeasurementRequest(method, url);
  const requestPromise = page.waitForRequest((r) => matches(r.method(), r.url()));
  const responsePromise = page.waitForResponse((r) => matches(r.request().method(), r.url()));
  await finish();
  const [request, response] = await Promise.all([requestPromise, responsePromise]);
  expect(response.ok()).toBe(true);
  expect(response.request().url()).toBe(request.url());
  const body: unknown = request.postDataJSON();
  if (!validMeasurement(body)) throw new Error("Invalid Measurement request body");
  return body;
}

function methodRuns(m: Measurement): Modality[] {
  const runs: Modality[] = [];
  for (const mark of m.marks) {
    let current: Modality | null = null;
    if (mark.kind === "key") current = "keyboard";
    else if (mark.kind === "press" && (mark.method === "touch" || mark.method === "mouse")) {
      current = mark.method;
    }
    if (current && runs[runs.length - 1] !== current) runs.push(current);
  }
  return runs;
}

test.describe("hybrid measurement", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "mobile project only");
    const origin = localhostOrigin(baseURL);
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
    );
  });

  test.beforeEach(({ page }, testInfo) => {
    const names: Record<string, string> = {
      "records touch, keyboard, mouse, touch methods, key intervals, transitions, activations": "mixed",
      "records multi-speed continuous mouse turns on a heading without touch": "turns",
    };
    const name = names[testInfo.title];
    if (!name) return;
    page.on("request", (request) => {
      if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/research/measurements")
        return;
      const body: unknown = request.postDataJSON();
      if (
        typeof body === "object" &&
        body !== null &&
        "operationId" in body &&
        typeof body.operationId === "string"
      ) {
        writeFileSync(
          join(dirname(String(testInfo.config.metadata.file)), `scenario-${name}.json`),
          JSON.stringify({ operationId: body.operationId }),
          { flag: "wx", mode: 0o600 }
        );
      }
    });
  });

  test("records touch, keyboard, mouse, touch methods, key intervals, transitions, activations", async ({
    page,
    baseURL,
  }) => {
    const origin = localhostOrigin(baseURL);
    const input = await beginRehearsal(page, origin);
    await input.tap();
    await expect(input).toBeFocused();
    await input.pressSequentially("M42", { delay: 60 });
    await page.getByRole("button", { name: /^Search$/i }).first().click();
    const result = page.getByText(/Ruled/).last();
    await result.waitFor({ state: "attached" });

    const body = await finishMeasurement(page, origin, () => result.tap());
    const summary = summarize(body);
    const runs = methodRuns(body);
    const transitions = summary.sequence.transitions.length;
    const keyIntervalMs = summary.keys.meanMs;

    expect(runs).toEqual(["touch", "keyboard", "mouse", "touch"]);
    expect(summary.sequence.methods).toEqual(runs);
    expect(transitions).toBeGreaterThanOrEqual(3);
    expect(keyIntervalMs).not.toBeNull();
    expect(keyIntervalMs ?? 0).toBeGreaterThan(0);
    expect(summary.quality.keyboard).toBe("measured");
    expect(body.marks.filter((mark) => mark.kind === "key").length).toBeGreaterThanOrEqual(3);
    expect(body.marks.filter((mark) => mark.kind === "activate")).toHaveLength(2);
    await expect(page.getByRole("heading", { name: "Fill in the form", exact: true })).toBeVisible();
  });

  test("records multi-speed continuous mouse turns on a heading without touch", async ({ page, baseURL }) => {
    const origin = localhostOrigin(baseURL);
    const input = await beginRehearsal(page, origin);
    const heading = page.getByRole("heading").first();
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeVisible();
    const box = await heading.boundingBox();
    const viewport = page.viewportSize();
    if (!box || !viewport) throw new Error("Expected heading box and viewport");

    let x = Math.round(Math.min(Math.max(box.x + box.width * 0.2, 40), viewport.width - 80));
    let y = Math.round(Math.min(Math.max(box.y + box.height / 2, 40), viewport.height - 120));
    await page.mouse.move(x, y, { steps: 8 });

    const legs = [
      { dx: 72, dy: 0 },
      { dx: 0, dy: 96 },
      { dx: -48, dy: 0 },
      { dx: 0, dy: -120 },
    ];
    for (const leg of legs) {
      for (let step = 1; step <= 8; step++) {
        await page.mouse.move(x + (leg.dx * step) / 8, y + (leg.dy * step) / 8);
        await page.waitForTimeout(20);
      }
      x += leg.dx;
      y += leg.dy;
    }

    const body = await finishMeasurement(page, origin, async () => {
      await input.click();
      await input.pressSequentially("M42", { delay: 60 });
      await page.getByRole("button", { name: /^Search$/i }).first().click();
      const result = page.getByText(/Ruled/).last();
      await result.waitFor({ state: "attached" });
      await result.click();
    });

    const summary = summarize(body);
    expect(summary.path).toBeGreaterThan(0);
    expect(summary.turns).toBeGreaterThanOrEqual(1);
    expect(summary.accelerations.length).toBeGreaterThan(0);
    expect(summary.speed ?? 0).toBeGreaterThan(0);
    expect(body.marks.some((mark) => mark.method === "touch")).toBe(false);
    expect(summary.contact.touchMs).toHaveLength(0);
    await expect(page.getByRole("heading", { name: "Fill in the form", exact: true })).toBeVisible();
  });
});
