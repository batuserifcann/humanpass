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
