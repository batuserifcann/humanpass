import { test, expect } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { schedule } from "@/research/automation";
import { act, delay, plan, scripted, tools } from "@/research/runners/scripted";
import { snapshotVisit } from "@/research/risk-v2-snapshot";

const rec = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});

test("risk v2 privacy withdrawal cascades captured snapshots", async ({ page, baseURL }, testInfo) => {
  const first = schedule[0];
  if (!first) throw new Error("schedule is empty");
  const { seed, family } = first;
  const file: unknown = testInfo.config.metadata.file;
  if (typeof file !== "string") throw new Error("missing metadata.file");
  const nodes = tools(page);
  const success = page.getByRole("heading", { name: "Sample vote recorded", exact: true });
  const origin = baseURL ? new URL(baseURL).origin : undefined;
  let accepted = 0;
  page.on("response", (response) => {
    const url = new URL(response.url());
    const local = origin === undefined || url.origin === origin;
    if (response.request().method() === "POST" && response.ok() && local && url.pathname === "/api/research/measurements") accepted += 1;
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    const http = url.protocol === "http:" || url.protocol === "https:";
    return http && (origin === undefined || url.origin !== origin) ? route.abort() : route.continue();
  });
  const runStep = async (index: number, sum = "") => {
    const choice = scripted(index, sum);
    const key = choice.action as keyof typeof nodes;
    if (!Object.hasOwn(nodes, key)) throw new Error(`invalid tool: ${choice.action}`);
    const control = nodes[key];
    await expect(control).toBeVisible();
    await expect(control).toBeEnabled();
    await page.waitForTimeout(delay(seed, index));
    await act(page, choice, family);
  };
  await page.goto("/research");
  for (let index = 0; index < plan.length - 1; index++) await runStep(index);
  await expect(success.or(nodes.answer).first()).toBeVisible({ timeout: 15_000 });
  if (await nodes.answer.isVisible()) {
    const prompt = await nodes.answer.locator("..").innerText();
    const sum = prompt.match(/\d+\s*\+\s*\d+/)?.[0];
    if (!sum) throw new Error(`missing challenge sum: ${prompt}`);
    await runStep(plan.length - 1, sum);
  }
  await expect(success).toBeVisible({ timeout: 15_000 });
  expect(accepted).toBe(3);
  const db = new DatabaseSync(file);
  try {
    const row = rec(db.prepare("SELECT study_session_id FROM study_sessions WHERE consent_active = 1 ORDER BY rowid DESC LIMIT 1").get());
    const id = row.study_session_id;
    if (typeof id !== "string" || !id) throw new Error("missing study session");
    const count = (sql: string): number => Number(rec(db.prepare(sql).get()).n ?? 0);
    db.exec("BEGIN IMMEDIATE");
    expect(db.isTransaction).toBe(true);
    const captured = snapshotVisit(db, id, "privacy", true);
    db.exec("COMMIT");
    const replay = snapshotVisit(db, id, "privacy", false);
    expect(replay).toEqual(captured);
    expect(replay).toHaveLength(3);
    expect(replay.every((item) => item.matched)).toBe(true);
    const raw = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND (name IN ('study_decisions_v1', 'study_shadow_v2') OR (name LIKE '%measurement%' AND lower(sql) LIKE '%session_id%'))").all();
    const tables = raw.map((value) => rec(value).name).filter((name): name is string => typeof name === "string");
    expect(tables).toContain("study_decisions_v1");
    expect(tables).toContain("study_shadow_v2");
    expect(tables.some((name) => name.includes("measurement"))).toBe(true);
    for (const name of tables) expect(count(`SELECT COUNT(*) AS n FROM "${name}"`)).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Withdraw consent and delete", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Visit data deleted", exact: true })).toBeVisible();
    for (const name of tables) await expect.poll(() => count(`SELECT COUNT(*) AS n FROM "${name}"`)).toBe(0);
    expect(snapshotVisit(db, id, "privacy", false)).toEqual([]);
  } finally {
    db.close();
  }
});
