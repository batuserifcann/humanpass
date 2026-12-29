import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { validMeasurement } from "@/lib/study/measurement-contract";

test.use({
  serviceWorkers: "block",
  viewport: { width: 1280, height: 800 },
});

test.skip(({ isMobile }) => Boolean(isMobile), "Desktop only");

const isMeasurementPost = (request: { method(): string; url(): string }): boolean =>
  request.method() === "POST" && new URL(request.url()).pathname === "/api/research/measurements";

async function blockExternal(context: BrowserContext): Promise<string[]> {
  const external: string[] = [];
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const local = url.origin === "http://127.0.0.1:3117";
    if (local) {
      await route.continue();
    } else {
      external.push(url.href);
      await route.abort();
    }
  });
  return external;
}

async function startCatalog(page: Page) {
  await page.goto("/research");
  const checkbox = page.getByRole("checkbox");
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  await page.getByRole("button", { name: "Consent and start" }).click();
  const heading = page.getByRole("heading", { name: "Find the product" });
  await expect(heading).toBeVisible();
  return heading;
}

test.beforeEach(({ page }, testInfo) => {
  const names: Record<string, string> = {
    "records catalog drag, keys and mouse activations in a direct V2 measurement": "desktopDrag",
    "records scroll after temporary viewport reduction and nothing after stop": "desktopScroll",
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

test("records catalog drag, keys and mouse activations in a direct V2 measurement", async ({
  page,
  context,
}) => {
  const external = await blockExternal(context);
  const heading = await startCatalog(page);
  const box = await heading.boundingBox();
  if (!box) throw new Error("Catalog heading is not visible");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const leftX = Math.max(8, x - 100);
  const rightX = Math.min(1240, x + 160);

  await page.mouse.move(leftX, y, { steps: 8 });
  await page.mouse.move(x, y, { steps: 8 });
  await page.waitForTimeout(120);
  await page.mouse.down();
  await page.mouse.move(rightX, y, { steps: 14 });
  await page.mouse.move(leftX, y, { steps: 14 });
  await page.waitForTimeout(120);
  await page.mouse.move(rightX, y, { steps: 12 });
  await page.waitForTimeout(120);
  await page.mouse.up();
  await page.waitForTimeout(120);

  const input = page.getByLabel("Product code");
  await input.click();
  await expect(input).toBeFocused();
  await input.pressSequentially("M42", { delay: 50 });
  await expect(input).toHaveValue("M42");

  await page.getByRole("button", { name: "Search", exact: true }).click();
  const result = page.getByRole("button", { name: "M42 · Ruled notebook" });
  await expect(result).toBeVisible();
  await page.waitForTimeout(120);

  const trustedEvents = await page.evaluate(async () => {
    const events: string[] = [];
    const onFocus = (ev: FocusEvent) => {
      if (ev.isTrusted && ev.target === window) events.push(ev.type);
    };
    window.addEventListener("focus", onFocus, true);
    window.addEventListener("blur", onFocus, true);
    const f = document.createElement("iframe");
    f.src = "about:blank";
    f.style.display = "none";
    try {
      document.body.appendChild(f);
      f.contentWindow!.focus();
      await new Promise((r) => setTimeout(r, 60));
      window.focus();
      await new Promise((r) => setTimeout(r, 60));
    } finally {
      window.removeEventListener("focus", onFocus, true);
      window.removeEventListener("blur", onFocus, true);
      f.remove();
    }
    return events;
  });
  expect(trustedEvents).toEqual(["blur", "focus"]);

  const [request, response] = await Promise.all([
    page.waitForRequest(isMeasurementPost),
    page.waitForResponse((r) => isMeasurementPost(r.request())),
    result.click(),
  ]);
  expect(response.status()).toBe(200);

  const body: unknown = request.postDataJSON();
  if (!validMeasurement(body)) throw new Error("Invalid direct V2 Measurement body");
  expect(body.version).toBe(2);

  const path = body.buckets.reduce((sum, b) => sum + b.path, 0);
  const turns = body.buckets.reduce((sum, b) => sum + b.turns, 0);
  const drag = body.buckets.reduce((sum, b) => sum + b.drag, 0);
  expect(path).toBeGreaterThan(0);
  expect(turns).toBeGreaterThan(0);
  expect(drag).toBeGreaterThan(0);

  const keys = body.marks.filter((m) => m.kind === "key");
  const activations = body.marks.filter((m) => m.kind === "activate");
  expect(keys.length).toBeGreaterThanOrEqual(3);
  expect(keys.every((m) => m.method === "keyboard")).toBe(true);
  expect(activations).toHaveLength(2);
  expect(activations.every((m) => m.method === "mouse")).toBe(true);
  const kinds = body.marks.map((m) => m.kind).filter((k) => k === "blur" || k === "focus");
  expect(kinds.indexOf("blur")).toBeGreaterThanOrEqual(0);
  expect(kinds.lastIndexOf("focus")).toBeGreaterThan(kinds.indexOf("blur"));
  expect(kinds.lastIndexOf("blur")).toBeLessThan(kinds.lastIndexOf("focus"));
  expect(body.marks.some((m) => m.method === "mouse")).toBe(true);
  expect(body.marks.some((m) => m.method === "keyboard")).toBe(true);
  await expect(page.getByRole("heading", { name: "Fill in the form", exact: true })).toBeVisible();
  expect(external).toEqual([]);
});

test("records scroll after temporary viewport reduction and nothing after stop", async ({
  page,
  context,
}) => {
  const external = await blockExternal(context);
  const heading = await startCatalog(page);
  const viewport = page.viewportSize() ?? { width: 1280, height: 800 };

  let measurementCount = 0;
  page.on("request", (r) => {
    if (isMeasurementPost(r)) measurementCount += 1;
  });
  const afterStop: string[] = [];
  let stopped = false;
  page.on("request", (r) => {
    const pathname = new URL(r.url()).pathname;
    if (stopped && pathname.startsWith("/api/research/")) afterStop.push(`${r.method()} ${pathname}`);
  });

  await page.setViewportSize({ width: viewport.width, height: 200 });
  const box = await heading.boundingBox();
  if (!box) throw new Error("Catalog heading is not visible");
  const mx = box.x + box.width / 2;
  const my = Math.min(160, Math.max(20, box.y + box.height / 2));
  await page.mouse.move(mx, my, { steps: 8 });
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(80);
  }
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.waitForTimeout(150);

  const downScroll = await page.evaluate(() => window.scrollY);
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, -80);
    await page.waitForTimeout(80);
  }
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(downScroll);
  await page.waitForTimeout(150);

  await page.setViewportSize(viewport);
  const input = page.getByLabel("Product code");
  await input.fill("M42");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const result = page.getByRole("button", { name: "M42 · Ruled notebook" });
  await expect(result).toBeVisible();

  const [request, response] = await Promise.all([
    page.waitForRequest(isMeasurementPost),
    page.waitForResponse((r) => isMeasurementPost(r.request())),
    result.click(),
  ]);
  expect(response.status()).toBe(200);

  const body: unknown = request.postDataJSON();
  if (!validMeasurement(body)) throw new Error("Invalid direct V2 Measurement body");
  expect(body.version).toBe(2);
  expect(body.buckets.reduce((sum, b) => sum + b.scrolls, 0)).toBeGreaterThan(0);
  expect(body.buckets.reduce((sum, b) => sum + b.travel, 0)).toBeGreaterThan(0);
  expect(body.buckets.reduce((sum, b) => sum + b.travel, 0)).toBeGreaterThan(
    Math.abs(body.buckets.reduce((sum, b) => sum + b.scroll, 0))
  );

  await expect(page.getByRole("heading", { name: "Fill in the form", exact: true })).toBeVisible();
  const countAtStop = measurementCount;
  expect(countAtStop).toBe(1);
  stopped = true;
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Collection stopped" })).toBeVisible();

  await page.mouse.move(80, 80, { steps: 10 });
  await page.mouse.wheel(0, 240);
  await page.keyboard.press("a");
  await page.mouse.wheel(0, -160);
  await page.waitForTimeout(500);

  expect(afterStop).toEqual([]);
  expect(measurementCount).toBe(countAtStop);
  expect(external).toEqual([]);
});
