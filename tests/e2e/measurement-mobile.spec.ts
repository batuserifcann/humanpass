import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { validMeasurement, type Measurement } from "@/lib/study/measurement-contract";

const MEASUREMENTS_PATH = "/api/research/measurements";

function isMeasurementRequest(method: string, url: string): boolean {
  return method === "POST" && new URL(url).pathname === MEASUREMENTS_PATH;
}

async function beginRehearsal(page: Page): Promise<Locator> {
  await page.goto("/research");
  const rehearsal = page.getByRole("checkbox").first();
  await rehearsal.tap();
  await expect(rehearsal).toBeChecked();
  await page
    .getByRole("button", { name: /consent|begin|start/i })
    .first()
    .tap();
  const input = page.getByLabel(/Product code/i).first();
  await expect(input).toBeVisible();
  return input;
}

async function search(page: Page, input: Locator): Promise<void> {
  await input.tap();
  await input.fill("M42");
  await page.getByRole("button", { name: /^Search$/i }).first().tap();
  await page
    .getByText(/Ruled/)
    .last()
    .waitFor({ state: "attached" });
}

async function finishTask(page: Page): Promise<Measurement> {
  const requestPromise = page.waitForRequest((r) => isMeasurementRequest(r.method(), r.url()));
  const responsePromise = page.waitForResponse((r) => isMeasurementRequest(r.request().method(), r.url()));
  await page
    .getByText(/Ruled/)
    .last()
    .tap();
  const [request, response] = await Promise.all([requestPromise, responsePromise]);
  expect(response.ok()).toBe(true);
  const body: unknown = JSON.parse(request.postData() ?? "null") as unknown;
  if (!validMeasurement(body)) throw new Error("Invalid Measurement request body");
  return body;
}

function expectTouchMeasurement(m: Measurement): void {
  expect(m.marks.filter((mark) => mark.kind === "activate")).toHaveLength(2);
  expect(m.marks.some((mark) => mark.kind === "press" && mark.method === "touch")).toBe(true);
  expect(m.marks.some((mark) => mark.kind === "release" && mark.method === "touch")).toBe(true);
  expect(m.marks.some((mark) => mark.method === "mouse")).toBe(false);
}

test.describe("mobile measurement", () => {
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "mobile project only");
    if (!baseURL) throw new Error("baseURL is required");
    const origin = new URL(baseURL).origin;
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
    );
  });

  test.beforeEach(({ page }, testInfo) => {
    const names: Record<string, string> = {
      "records touch presses, releases, and two activations without mouse": "mobileTap",
      "performs genuine CDP touch scroll at reduced height before finishing": "mobileScroll",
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

  test("records touch presses, releases, and two activations without mouse", async ({ page }) => {
    const input = await beginRehearsal(page);
    await search(page, input);
    expectTouchMeasurement(await finishTask(page));
    await expect(page.getByRole("heading", { name: "Fill in the form", exact: true })).toBeVisible();
  });

  test("performs genuine CDP touch scroll at reduced height before finishing", async ({ page, context }) => {
    const input = await beginRehearsal(page);
    await search(page, input);

    const viewport = page.viewportSize();
    if (!viewport) throw new Error("Expected viewport size");
    const height = Math.max(240, Math.floor(viewport.height * 0.35));
    await page.setViewportSize({ width: viewport.width, height });

    const before = await page.evaluate(() => window.scrollY);
    const cdp = await context.newCDPSession(page);
    const x = Math.round(viewport.width / 2);
    const startY = Math.round(height * 0.8);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: startY }] });
    await page.waitForTimeout(40);
    for (let step = 1; step <= 10; step++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: startY - step * 16 }],
      });
      await page.waitForTimeout(20);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 10);
    const after = await page.evaluate(() => window.scrollY);
    expect(after - before).toBeGreaterThan(10);

    const body = await finishTask(page);
    expectTouchMeasurement(body);
    expect(body.marks.some((m) => (m.kind === "input" || m.kind === "bulk") && m.method === "unknown")).toBe(
      true
    );
    expect(body.marks.some((m) => m.kind === "cancel" && m.method === "touch")).toBe(true);
    expect(body.buckets.reduce((sum, b) => sum + b.scrolls, 0)).toBeGreaterThan(0);
    expect(body.buckets.reduce((sum, b) => sum + b.travel, 0)).toBeGreaterThan(0);
    await expect(page.getByRole("heading", { name: "Fill in the form", exact: true })).toBeVisible();
  });
});
