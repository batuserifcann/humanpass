import { expect, test, type Page } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { rmSync } from "node:fs";
import { dirname } from "node:path";

const production = process.env.HUMANPASS_LAB_PRODUCTION === "1";
const blocked = new WeakMap<object, string[]>();

test.beforeEach(async ({ context, baseURL }) => {
  const urls: string[] = [];
  blocked.set(context, urls);
  if (!production) return;
  if (!baseURL) throw new Error("HUMANPASS_LAB_PRODUCTION=1 requires a baseURL");
  const allowed = new URL(baseURL).origin;
  await context.route(/^https?:\/\//, async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === allowed) return route.continue();
    urls.push(url.origin);
    await route.abort();
  });
});

test.afterEach(({ context }, info) => {
  rmSync(dirname(info.config.metadata.file), { recursive: true, force: true });
  expect(blocked.get(context) ?? []).toEqual([]);
});

async function begin(page: Page) {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/research/")) requests.push(r.url());
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/research\/?$/);
  expect(requests).toEqual([]);
  const submit = page.getByRole("button", { name: "Consent and start" });
  await expect(submit).toBeDisabled();
  await page.getByRole("checkbox").check();
  await expect(submit).toBeEnabled();
  expect(requests).toEqual([]);
  await submit.click();
  await expect(page.getByLabel("Product code")).toBeVisible();
}
async function tasks(page: Page) {
  await begin(page);
  await page.getByLabel("Product code").pressSequentially("M42");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /Ruled/ }).press("Enter");
  await page.getByLabel("Color").fill("Blue");
  await page.getByLabel("Quantity").selectOption("2");
  await page.getByText("Submit form").click();
  await page.getByRole("radio", { name: /Library/ }).check();
}

for (const mode of ["slow", "fast", "missing", "cancel"]) {
  test("P20/P22 · " + mode, async ({ page }, info) => {
    const file = info.config.metadata.file;
    const errors: string[] = [];
    // Every POST /api/research/actions request and response; only a committed vote returns 201.
    const posts: string[] = [];
    const actions: number[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && new URL(r.url()).pathname === "/api/research/actions")
        posts.push(r.url());
    });
    page.on("response", (r) => {
      if (r.request().method() === "POST" && new URL(r.url()).pathname === "/api/research/actions")
        actions.push(r.status());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await tasks(page);
    if (mode === "missing")
      await page.route("http://127.0.0.1:3116/api/research/events", async (route) => {
        const batch = route.request().postDataJSON();
        // Remove completion in transit. The server still evaluates the actual received data.
        batch.events = batch.events.filter((e: { type: string }) => e.type !== "task_complete");
        await route.continue({ postData: JSON.stringify(batch) });
      });
    if (mode === "slow") await page.waitForTimeout(1050);
    await page.getByText("Submit vote").click();
    if (mode !== "slow") {
      await expect(page.getByRole("heading", { name: "Verify the vote" })).toBeVisible();
      if (mode === "cancel") {
        const cancel = page.waitForResponse(
          (r) =>
            r.request().method() === "POST" &&
            new URL(r.url()).pathname === "/api/research/step-up/cancel"
        );
        await page.getByText("Cancel").click();
        await expect(page.getByText("Collection stopped")).toBeVisible();
        const response = await cancel;
        expect(response.status()).toBe(200);
        expect(await response.json()).toEqual({ cancelled: true });
      } else {
        const field = page.getByLabel(/What is/);
        const numbers = (await field.locator("..").innerText()).match(/\d+/g)!.map(Number);
        await field.fill("0");
        await field.press("Enter");
        await expect(page.getByRole("main").getByRole("alert")).toContainText("Attempts remaining");
        // A wrong answer must not send or commit a vote yet.
        expect(posts).toEqual([]);
        expect(actions).toEqual([]);
        await field.fill(String(numbers[0] + numbers[1]));
        await field.press("Enter");
      }
    }
    if (mode !== "cancel") await expect(page.getByText("Sample vote recorded")).toBeVisible();
    if (mode === "cancel") {
      expect(posts).toEqual([]);
      expect(actions).toEqual([]);
    } else {
      expect(posts).toHaveLength(1);
      expect(actions).toEqual([201]);
    }
    const db = new DatabaseSync(file, { readOnly: true });
    const rows = db.prepare("SELECT * FROM study_decisions_v1").all();
    expect(rows).toHaveLength(3);
    const sampleVote = rows.find((row) => row.task_id === "sample_vote");
    expect(sampleVote).toBeDefined();
    const decision = JSON.parse(String(sampleVote!.decision_json));
    expect(decision.state).toBe(
      mode === "slow" ? "low_risk" : mode === "missing" ? "insufficient_evidence" : "needs_verification"
    );
    const votes = db.prepare("SELECT * FROM study_vote_commits_v1").all();
    if (mode === "cancel") {
      expect(votes).toHaveLength(0);
      const challenge = db
        .prepare("SELECT * FROM study_challenges WHERE assessment_id = ?")
        .get(decision.assessmentId);
      expect(challenge).toBeDefined();
      expect(challenge!.outcome).toBe("cancelled");
    } else {
      expect(votes).toHaveLength(1);
    }
    const raw = String(db.prepare("SELECT visit_json FROM study_sessions").get()!.visit_json);
    expect(raw).not.toMatch(/M42|Blue|hp_study/);
    expect(JSON.parse(raw).observations).toHaveLength(6);
    await page.getByText("Review decisions").click();
    await page.getByLabel("Decision filter").selectOption(decision.state);
    await page.locator("summary").filter({ hasText: "Sample vote" }).click();
    await expect(page.getByText(decision.assessmentId)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByText("Withdraw consent and delete").click();
    await expect(page.getByRole("checkbox")).toBeVisible();
    expect(db.prepare("SELECT * FROM study_sessions").all()).toHaveLength(0);
    db.close();
    expect(errors).toEqual([]);
  });
}
test("stop and withdraw before completing the first task", async ({ page }) => {
  await begin(page);
  await page.getByText("Stop").click();
  await page.getByText("Withdraw consent and delete").click();
  await expect(page.getByText("Visit data deleted")).toBeVisible();
});

test("P17 · expired decision cannot be committed", async ({ page }, info) => {
  await tasks(page);
  await page.getByText("Submit vote").click();
  const field = page.getByLabel(/What is/);
  await expect(field).toBeVisible();
  const db = new DatabaseSync(info.config.metadata.file);
  try {
    db.exec("UPDATE study_decisions_v1 SET expires_at_ms=1 WHERE task_id='sample_vote'");
    const numbers = (await field.locator("..").innerText()).match(/\d+/g)!.map(Number);
    await field.fill(String(numbers[0] + numbers[1]));
    await field.press("Enter");
    await expect(page.getByText(/The decision has expired/)).toBeVisible();
    expect(db.prepare("SELECT * FROM study_vote_commits_v1").all()).toHaveLength(0);
  } finally {
    db.close();
  }
});

test("P18 · keyboard navigation with delayed requests and an interrupted commit", async ({ page }, info) => {
  await page.route("http://127.0.0.1:3116/api/research/tasks", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.continue();
  });
  await page.goto("/research");
  await page.getByRole("checkbox").focus();
  const key = (key: string) => page.keyboard.press(key);
  await key("Space");
  await key("Tab");
  await key("Enter");
  await expect(page.getByRole("heading", { name: "Find the product" })).toBeFocused();
  await key("Tab");
  await page.keyboard.type("M42");
  await key("Enter");
  await key("Tab");
  await key("Tab");
  await key("Enter");
  await expect(page.getByRole("heading", { name: "Fill in the form" })).toBeFocused();
  await key("Tab");
  await page.keyboard.type("Blue");
  await key("Tab");
  await key("2");
  await expect(page.getByLabel("Quantity")).toHaveValue("2");
  await key("Tab");
  await key("Enter");
  await expect(page.getByRole("heading", { name: "Cast a sample vote" })).toBeFocused();
  await key("Tab");
  await key("Space");
  await key("Tab");
  await page.route("http://127.0.0.1:3116/api/research/actions", (r) => r.abort());
  await page.waitForTimeout(1050);
  await key("Enter");
  await expect(page.getByText(/result could not be verified/)).toBeVisible();
  const db = new DatabaseSync(info.config.metadata.file, { readOnly: true });
  try {
    expect(db.prepare("SELECT * FROM study_vote_commits_v1").all()).toHaveLength(0);
    expect(String(db.prepare("SELECT visit_json FROM study_sessions").get()?.visit_json)).not.toContain(
      '"pointer"'
    );
  } finally {
    db.close();
  }
});

test("P22 · an older decision panel cannot delete a newer tab's visit", async ({ page, context }, info) => {
  await begin(page);
  await page.getByText("Stop").click();
  await page.getByText("Review decisions").click();
  await expect(page.getByText("No records with this filter.")).toBeVisible();
  const other = await context.newPage();
  await begin(other);
  const result = page.waitForResponse((r) => r.request().method() === "DELETE");
  await page.getByText("Withdraw consent and delete").click();
  expect((await result).status()).toBe(403);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  const db = new DatabaseSync(info.config.metadata.file, { readOnly: true });
  try {
    expect(db.prepare("SELECT count(*) AS n FROM study_sessions").get()?.n).toBe(2);
    await other.getByText("Withdraw consent and delete").click();
    await expect(other.getByText("Visit data deleted")).toBeVisible();
    expect(db.prepare("SELECT count(*) AS n FROM study_sessions").get()?.n).toBe(1);
  } finally {
    db.close();
  }
});

test("P22 · a replaced session cannot open another visit from the previous task tab", async ({
  page,
  context,
}) => {
  await begin(page);
  await page.getByText("Stop").click();
  const other = await context.newPage();
  await begin(other);
  const result = page.waitForResponse((r) => r.url().includes("/api/research/decisions?"));
  await page.getByText("Review decisions").click();
  expect((await result).status()).toBe(403);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page.getByText("Withdraw consent and delete")).toHaveCount(0);
});
