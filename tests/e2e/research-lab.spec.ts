import { expect, test, type Page } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { rmSync } from "node:fs";
import { dirname } from "node:path";

test.afterEach(({}, info) => rmSync(dirname(info.config.metadata.file), { recursive: true, force: true }));

async function begin(page: Page) {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/research/")) requests.push(r.url());
  });
  await page.goto("/research");
  const submit = page.getByRole("button", { name: "İzin ver ve başla" });
  await expect(submit).toBeDisabled();
  await page.getByRole("checkbox").check();
  await expect(submit).toBeEnabled();
  expect(requests).toEqual([]);
  await submit.click();
  await expect(page.getByLabel("Ürün kodu")).toBeVisible();
}
async function tasks(page: Page) {
  await begin(page);
  await page.getByLabel("Ürün kodu").pressSequentially("M42");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /Çizgili/ }).press("Enter");
  await page.getByLabel("Renk").fill("Mavi");
  await page.getByLabel("Adet").selectOption("2");
  await page.getByText("Formu gönder").click();
  await page.getByRole("radio", { name: /Kütüphane/ }).check();
}

for (const mode of ["slow", "fast", "missing", "cancel"]) {
  test("P20/P22 · " + mode, async ({ page }, info) => {
    const file = info.config.metadata.file;
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await tasks(page);
    if (mode === "missing")
      await page.route("**/api/research/events", async (route) => {
        const batch = route.request().postDataJSON();
        // Remove completion in transit. The server still evaluates the actual received data.
        batch.events = batch.events.filter((e: { type: string }) => e.type !== "task_complete");
        await route.continue({ postData: JSON.stringify(batch) });
      });
    if (mode === "slow") await page.waitForTimeout(1050);
    await page.getByText("Oyu gönder").click();
    if (mode !== "slow") {
      await expect(page.getByRole("heading", { name: "Oyu doğrula" })).toBeVisible();
      if (mode === "cancel") {
        await page.getByText("İptal et").click();
        await expect(page.getByText("Toplama durdu")).toBeVisible();
      } else {
        const field = page.getByLabel(/kaç eder/);
        const numbers = (await field.locator("..").innerText()).match(/\d+/g)!.map(Number);
        await field.fill("0");
        await field.press("Enter");
        await expect(page.getByRole("main").getByRole("alert")).toContainText("Kalan deneme");
        await field.fill(String(numbers[0] + numbers[1]));
        await field.press("Enter");
      }
    }
    if (mode !== "cancel") await expect(page.getByText("Örnek oy kaydedildi")).toBeVisible();
    const db = new DatabaseSync(file, { readOnly: true });
    const rows = db.prepare("SELECT * FROM study_decisions_v1").all();
    expect(rows).toHaveLength(3);
    const decision = JSON.parse(String(rows[2].decision_json));
    expect(decision.state).toBe(
      mode === "slow" ? "low_risk" : mode === "missing" ? "insufficient_evidence" : "needs_verification"
    );
    expect(db.prepare("SELECT * FROM study_vote_commits_v1").all()).toHaveLength(mode === "cancel" ? 0 : 1);
    const raw = String(db.prepare("SELECT visit_json FROM study_sessions").get()!.visit_json);
    expect(raw).not.toMatch(/M42|Mavi|hp_study/);
    expect(JSON.parse(raw).observations).toHaveLength(6);
    await page.getByText("Kararları incele").click();
    await page.getByLabel("Karar filtresi").selectOption(decision.state);
    await page.locator("summary").filter({ hasText: "Örnek oy" }).click();
    await expect(page.getByText(decision.assessmentId)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByText("İzni geri çek ve sil").click();
    await expect(page.getByRole("checkbox")).toBeVisible();
    expect(db.prepare("SELECT * FROM study_sessions").all()).toHaveLength(0);
    db.close();
    expect(errors).toEqual([]);
  });
}
test("stop and withdraw before completing the first task", async ({ page }) => {
  await begin(page);
  await page.getByText("Durdur").click();
  await page.getByText("İzni geri çek ve sil").click();
  await expect(page.getByText("Ziyaret verileri silindi")).toBeVisible();
});

test("P17 · expired decision cannot be committed", async ({ page }, info) => {
  await tasks(page);
  await page.getByText("Oyu gönder").click();
  const field = page.getByLabel(/kaç eder/);
  await expect(field).toBeVisible();
  const db = new DatabaseSync(info.config.metadata.file);
  try {
    db.exec("UPDATE study_decisions_v1 SET expires_at_ms=1 WHERE task_id='sample_vote'");
    const numbers = (await field.locator("..").innerText()).match(/\d+/g)!.map(Number);
    await field.fill(String(numbers[0] + numbers[1]));
    await field.press("Enter");
    await expect(page.getByText(/Kararın süresi doldu/)).toBeVisible();
    expect(db.prepare("SELECT * FROM study_vote_commits_v1").all()).toHaveLength(0);
  } finally {
    db.close();
  }
});

test("P18 · keyboard navigation with delayed requests and an interrupted commit", async ({ page }, info) => {
  await page.route("**/api/research/tasks", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.continue();
  });
  await page.goto("/research");
  await page.getByRole("checkbox").focus();
  const key = (key: string) => page.keyboard.press(key);
  await key("Space");
  await key("Tab");
  await key("Enter");
  await expect(page.getByRole("heading", { name: "Ürünü bul" })).toBeFocused();
  await key("Tab");
  await page.keyboard.type("M42");
  await key("Enter");
  await key("Tab");
  await key("Tab");
  await key("Enter");
  await expect(page.getByRole("heading", { name: "Formu doldur" })).toBeFocused();
  await key("Tab");
  await page.keyboard.type("Mavi");
  await key("Tab");
  await key("2");
  await expect(page.getByLabel("Adet")).toHaveValue("2");
  await key("Tab");
  await key("Enter");
  await expect(page.getByRole("heading", { name: "Örnek oy ver" })).toBeFocused();
  await key("Tab");
  await key("Space");
  await key("Tab");
  await page.route("**/api/research/actions", (r) => r.abort());
  await page.waitForTimeout(1050);
  await key("Enter");
  await expect(page.getByText(/Sonuç doğrulanamadı/)).toBeVisible();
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
  await page.getByText("Durdur").click();
  await page.getByText("Kararları incele").click();
  await expect(page.getByText("Bu filtreyle kayıt yok.")).toBeVisible();
  const other = await context.newPage();
  await begin(other);
  const result = page.waitForResponse((r) => r.request().method() === "DELETE");
  await page.getByText("İzni geri çek ve sil").click();
  expect((await result).status()).toBe(403);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  const db = new DatabaseSync(info.config.metadata.file, { readOnly: true });
  try {
    expect(db.prepare("SELECT count(*) AS n FROM study_sessions").get()?.n).toBe(2);
    await other.getByText("İzni geri çek ve sil").click();
    await expect(other.getByText("Ziyaret verileri silindi")).toBeVisible();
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
  await page.getByText("Durdur").click();
  const other = await context.newPage();
  await begin(other);
  const result = page.waitForResponse((r) => r.url().includes("/api/research/decisions?"));
  await page.getByText("Kararları incele").click();
  expect((await result).status()).toBe(403);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page.getByText("İzni geri çek ve sil")).toHaveCount(0);
});
