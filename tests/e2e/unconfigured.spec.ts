import { expect, test } from "@playwright/test";

test("root opens the local study without contacting other services or starting a visit", async ({ page, baseURL }) => {
  const unexpected: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL || url.pathname.startsWith("/api/")) {
      unexpected.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/research$/);
  await expect(page.getByRole("heading", { name: "One visit, three short tasks" })).toBeVisible();
  const start = page.getByRole("button", { name: "Consent and start" });
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox").check();
  await expect(start).toBeEnabled();
  expect(unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test("app is live but an unconfigured store cannot accept visits", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true, app: { ready: true }, study: { configured: false } });
  const session = await request.post("/api/research/sessions", { data: { consent: true, version: 1 } });
  expect(session.status()).toBe(503);
  expect(await session.json()).toEqual({ error: "STUDY_UNAVAILABLE" });
  expect(session.headers()["set-cookie"]).toBeUndefined();
});

test("retired demo pages and endpoints do not accept requests", async ({ request }) => {
  for (const path of [
    "/demo", "/verify", "/vote", "/rewards", "/status", "/activity", "/humans", "/simulator",
    "/developers", "/health", "/api/proof/status", "/api/reward/status", "/api/humans/live",
    "/api/activity", "/api/vote/results",
  ]) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
  }
  for (const path of ["/api/challenge/start", "/api/challenge/verify", "/api/reward/claim", "/api/vote"]) {
    expect((await request.post(path, { data: {}, maxRedirects: 0 })).status(), path).toBe(404);
  }
});
