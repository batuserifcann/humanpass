import { test, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { schedule } from "@/research/automation";
import { act, delay, plan, scripted, tools } from "@/research/runners/scripted";

test.describe("measurement matrix", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "desktop only");
  test.use({ viewport: { width: 1280, height: 800 } });

  for (const { seed, family } of schedule) {
    test(`${family}-${seed}`, async ({ page, baseURL }, testInfo) => {
      test.setTimeout(90_000);
      const nodes = tools(page);
      const success = page.getByRole("heading", { name: "Sample vote recorded", exact: true });
      const origin = baseURL ? new URL(baseURL).origin : undefined;
      const steps: { action: string }[] = [];
      let studySessionId: string | null = null;
      let accepted = 0;
      let challenged = false;
      let completed = false;
      let timings: { events: number[]; measurements: number[]; assess: number[] } = {
        events: [],
        measurements: [],
        assess: [],
      };

      page.on("response", (response) => {
        if (response.request().method() !== "POST" || !response.ok()) return;
        const url = new URL(response.url());
        if (origin !== undefined && url.origin !== origin) return;
        if (url.pathname === "/api/research/measurements") accepted += 1;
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
        steps.push({ action: choice.action });
      };

      try {
        await page.route("**/*", (route) => {
          const url = new URL(route.request().url());
          const http = url.protocol === "http:" || url.protocol === "https:";
          return http && (origin === undefined || url.origin !== origin) ? route.abort() : route.continue();
        });
        await page.goto("/research");

        for (let index = 0; index < plan.length - 1; index++) await runStep(index);

        await expect(success.or(nodes.answer).first()).toBeVisible({ timeout: 15_000 });

        if (await nodes.answer.isVisible()) {
          challenged = true;
          const prompt = await nodes.answer.locator("..").innerText();
          const sum = prompt.match(/\d+\s*\+\s*\d+/)?.[0];
          if (!sum) throw new Error(`missing challenge sum: ${prompt}`);
          await runStep(plan.length - 1, sum);
        }

        await expect(success).toBeVisible({ timeout: 15_000 });
        expect(steps.map((step) => step.action)).toEqual(challenged ? plan : plan.slice(0, -1));

        expect(accepted).toBe(3);

        const code = page.locator("code").first();
        await expect(code).toBeVisible();
        const shownSession = ((await code.textContent()) ?? "").trim();
        studySessionId = shownSession || null;
        expect(shownSession.length).toBeGreaterThan(0);
        expect(studySessionId).toBe(shownSession);

        timings = await page.evaluate(() => {
          const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
          const durations = (pathname: string): number[] =>
            entries
              .filter((entry) => new URL(entry.name).pathname === pathname)
              .map((entry) => entry.duration)
              .filter((duration) => typeof duration === "number" && Number.isFinite(duration))
              .map((duration) => Math.round(duration * 1000) / 1000);
          return {
            events: durations("/api/research/events"),
            measurements: durations("/api/research/measurements"),
            assess: durations("/api/research/assess"),
          };
        });
        expect(timings.events.length).toBeGreaterThanOrEqual(3);
        expect(timings.measurements).toHaveLength(3);
        expect(timings.assess.length).toBeGreaterThanOrEqual(3);
        completed = true;
      } finally {
        const manifest = {
          source: "rehearsal",
          controllerGroupId: family,
          seed,
          origin: completed ? "scripted_bot" : "unknown",
          status: completed ? "completed" : testInfo.status === "timedOut" ? "timeout" : "failed",
          studySessionId,
          taskVersion: 1,
          costUSD: 0,
          steps,
          timings,
        };
        await writeFile(
          join(dirname(testInfo.config.metadata.file), `${family}-${seed}.json`),
          `${JSON.stringify(manifest, null, 2)}\n`,
          { flag: "wx", mode: 0o600 }
        );
      }
    });
  }
});
