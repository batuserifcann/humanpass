import { test, expect } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { extraCases } from "@/research/risk-v2-matrix";
import { plan, scripted, tools } from "@/research/runners/scripted";

import { validMeasurement } from "@/lib/study/measurement-contract";

function signals(raw: string | null) {
  if (raw === null) throw new Error("Missing measurement");
  const parsed: unknown = JSON.parse(raw);
  if (!validMeasurement(parsed)) throw new Error("Invalid measurement");
  return {
    motion: parsed.buckets.filter((b) => b.moves > 0).length >= 2,
    keys: parsed.marks.some((m) => m.kind === "key"),
    touch: parsed.marks.some((m) => m.kind === "press" && m.method === "touch"),
    pen: parsed.marks.some((m) => m.kind === "press" && m.method === "pen"),
  };
}

for (const item of extraCases) {
  test(`${item.profile}-${item.repeat}`, async ({ page, baseURL }, testInfo) => {
    test.setTimeout(90_000);
    test.skip(/mobile/i.test(testInfo.project.name) !== item.mobile, "project mismatch");
    const nodes = tools(page);
    const packets: (string | null)[] = [];
    let studySessionId: string | null = null, completed = false;
    const mixed = item.profile === "mouseKeys" || item.profile === "touchKeys";
    const pause = (ms = item.delay) => page.waitForTimeout(Math.max(5, ms));
    const pointAt = async (el: Locator, touch: boolean) => {
      await el.scrollIntoViewIfNeeded();
      const box = await el.boundingBox(); if (!box) throw new Error("hidden");
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    };
    const headingMotion = async (heading: Locator) => {
      await heading.scrollIntoViewIfNeeded(); await expect(heading).toBeVisible();
      if (item.profile !== "mouse" && item.profile !== "mouseKeys" && item.profile !== "pen") return;
      const box = await heading.boundingBox(); if (!box) throw new Error("hidden");
      for (let round = 0; round < 2; round++) {
        if (round) await page.waitForTimeout(1_100);
        if (item.profile !== "pen") {
          for (let i = 0; i < 6; i++) await page.mouse.move(box.x + box.width * (0.2 + i * 0.1), box.y + box.height * 0.5, { steps: 3 });
        } else await heading.evaluate(async (el) => {
          const r = el.getBoundingClientRect();
          const fire = (type: string, i: number) => el.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, composed: true, pointerId: 11, pointerType: "pen", isPrimary: true,
            button: 0, buttons: type === "pointerup" ? 0 : 1, pressure: type === "pointerup" ? 0 : 0.5,
            clientX: r.left + r.width * (0.15 + i * 0.09), clientY: r.top + r.height / 2,
          }));
          fire("pointerdown", 0);
          for (let i = 1; i <= 6; i++) { fire("pointermove", i); await new Promise<void>((ok) => setTimeout(ok, 18)); }
          fire("pointerup", 7);
        });
      }
    };
    const perform = async (index: number, sum = "") => {
      const choice = scripted(index, sum);
      const hasTool = (key: string): key is keyof typeof nodes => Object.hasOwn(nodes, key);
      if (!hasTool(choice.action)) throw new Error("invalid_tool");
      const name = choice.action; const el = nodes[name];
      await expect(el).toBeVisible(); await expect(el).toBeEnabled(); await pause();
      const value = name === "code_M42" ? "M42" : name === "color_Mavi" ? "Blue" : String(choice.value ?? "");
      if (name === "quantity_2") await el.selectOption("2");
      else if (name === "code_M42" || name === "color_Mavi" || name === "answer") {
        if (item.profile === "keyboard" || mixed) await el.pressSequentially(value, { delay: item.delay });
        else await el.fill(value);
        if (name === "answer") await el.press("Enter");
      } else if (item.profile === "keyboard") {
        const tabs = name === "vote" ? 4 : name === "library_A" ? 2 : 0;
        for (let i = 0; i < tabs; i++) { await page.keyboard.press("Tab"); await pause(20); }
        await el.press(name === "consent" || name === "library_A" ? "Space" : "Enter");
      } else if (item.profile === "pen") await el.click();
      else if (name === "vote" && mixed) { await page.keyboard.press("Tab"); await el.press("Enter"); }
      else await pointAt(el, item.profile === "touch" || item.profile === "touchKeys");
    };
    try {
      const base = baseURL ? new URL(baseURL) : null;
      if (!base || (base.host !== "localhost:3117" && base.host !== "127.0.0.1:3117")) throw new Error("local_base_required");
      const origin = base.origin;
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        return (url.protocol === "http:" || url.protocol === "https:") && url.origin !== origin ? route.abort() : route.continue();
      });
      page.on("response", (response) => {
        const url = new URL(response.url());
        if (response.request().method() !== "POST" || !response.ok() || url.origin !== origin) return;
        if (url.pathname === "/api/research/measurements") packets.push(response.request().postData());
      });
      await page.goto("/research"); await perform(0); await perform(1);
      const stages = [{ title: "Find the product", from: 2, to: 4 }, { title: "Fill in the form", from: 5, to: 7 }, { title: "Cast a sample vote", from: 8, to: 9 }];
      for (const { title, from, to } of stages) {
        await headingMotion(page.getByRole("heading", { name: title, exact: true }));
        for (let i = from; i <= to; i++) await perform(i);
      }
      const success = page.getByRole("heading", { name: "Sample vote recorded", exact: true });
      const verify = page.getByRole("heading", { name: "Verify the vote", exact: true });
      const mathInput = page.getByLabel(/What is/);
      await expect(success.or(verify).or(mathInput).first()).toBeVisible({ timeout: 15_000 });
      if (await mathInput.isVisible()) {
        const sum = (await mathInput.locator("..").innerText()).match(/\d+\s*\+\s*\d+/)?.[0];
        if (!sum) throw new Error("missing_math"); else await perform(plan.length - 1, sum);
      }
      await expect(success).toBeVisible({ timeout: 15_000 });
      await expect.poll(() => packets.length, { timeout: 10_000 }).toBe(3);
      packets.map(signals).forEach((s) => {
        if (item.profile === "keyboard" || mixed) expect(s.keys).toBe(true);
        if (item.profile === "mouse" || item.profile === "mouseKeys" || item.profile === "pen") expect(s.motion).toBe(true);
        if (item.profile === "pen") expect(s.pen).toBe(true);
        if (item.profile === "touch" || item.profile === "touchKeys") expect(s.touch).toBe(true);
      });
      const code = page.locator("code").first(); await expect(code).toBeVisible();
      studySessionId = ((await code.textContent()) ?? "").trim() || null; expect(studySessionId).not.toBeNull(); completed = true;
    } finally {
      await writeFile(join(dirname(testInfo.config.metadata.file), `extra-${item.profile}-${item.repeat}.json`),
        `${JSON.stringify({ profile: item.profile, repeat: item.repeat, studySessionId, completed, measurements: packets.length })}\n`,
        { flag: "wx", mode: 0o600 });
    }
  });
}
