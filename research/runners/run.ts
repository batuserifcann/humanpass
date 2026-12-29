import { holdout, reserved } from "./holdout";
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync, openSync, closeSync, unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { digest } from "@/lib/study/operation";
import { STUDY_TASK_VERSION } from "@/lib/study/contracts";
import { act, controllers, delay, plan, scripted, tools } from "./scripted";
import { createAgentSession, prompt, type Choice, type Usage } from "./agent";

const origin = "http://127.0.0.1:3115";
const family = process.argv[2] ?? "semantic";
const seed = Number(process.argv[3] ?? 1);
const agent = family === "agent";
const model = process.env.HUMANPASS_LOCAL_MODEL;
const runId = randomUUID();
const benchmark = process.env.HUMANPASS_BENCH_ID;
if (benchmark && (!/^[a-f0-9-]{36}$/.test(benchmark) || agent || process.env.HUMANPASS_G3))
  throw new Error("invalid_benchmark");
const lock = process.env.HUMANPASS_G3;
const blind = reserved.some((name) => name === family) || !!lock;
const steps: { action: string; atMs: number; usage?: Usage; value?: number }[] = [];
const controllerHash = digest(
  ["run", "scripted", "agent", "holdout"]
    .map((name) => readFileSync("research/runners/" + name + ".ts", "utf8"))
    .join("\n") + family
);
const record = {
  schemaVersion: 1,
  taskVersion: STUDY_TASK_VERSION,
  runId,
  seed,
  controllerHash,
  toolVersion: 1,
  controllerGroupId: agent ? "local-" + digest(model ?? "").slice(0, 16) : family,
  source: blind ? "holdout" : process.env.HUMANPASS_STUDY_PHASE ?? "rehearsal",
  lock,
  status: "failed",
  origin: "unknown",
  studySessionId: null as string | null,
  provider: agent ? "ollama-local" : null,
  model: agent ? model : null,
  promptHash: agent ? digest(prompt) : null,
  steps,
  error: null as string | null,
  costUSD: 0,
  durationMs: 0,
};

async function run() {
  if (
    blind &&
    (!lock ||
      !/^[a-f0-9]{64}$/.test(lock) ||
      !process.env.HUMANPASS_EXPECT_POLICY ||
      (!agent && !reserved.some((name) => name === family)))
  )
    throw new Error("g3_required");
  if (!Number.isSafeInteger(seed) || seed < 0 || (!blind && !agent && !controllers.some((c) => c === family)))
    throw new Error("invalid_controller");
  if (agent && (!model || process.env.HUMANPASS_LOCAL_INFERENCE !== "free-offline")) {
    record.status = "not_run";
    return;
  }
  const started = Date.now();
  const signal = AbortSignal.timeout(180_000);
  const browser = await chromium.launch({ headless: process.env.HUMANPASS_HEADED !== "1" });
  signal.addEventListener("abort", () => void browser.close(), { once: true });
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    page.setDefaultTimeout(15_000);
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
    );
    if (benchmark) await page.route(origin + "/api/research/sessions", route =>
      route.continue({ headers: { ...route.request().headers(), "x-hp-benchmark": benchmark } }));
    page.on("response", async (r) => {
      if (r.url() === origin + "/api/research/sessions" && r.status() === 201) {
        const data = await r.json().catch(() => null);
        if (data) record.studySessionId = data.studySessionId;
      }
    });
    await page.goto(origin + "/research");
    await page.getByText("Local rehearsal · 3 tasks").waitFor();
    const marker = page.locator("main.study");
    if (
      (await marker.getAttribute("data-phase")) !== record.source ||
      (blind && (await marker.getAttribute("data-lock")) !== process.env.HUMANPASS_POLICY_HASH) ||
      blind !== ((await marker.getAttribute("data-blind")) === "yes") ||
      (blind && (await marker.getAttribute("data-policy")) !== process.env.HUMANPASS_EXPECT_POLICY)
    )
      throw new Error("lab_mismatch");
    await page.waitForFunction(
      () => document.querySelector("main article") !== null && document.readyState === "complete"
    );
    const nodes = tools(page);
    const done = page.getByRole("heading", { name: "Sample vote recorded" });
    const agentSession = createAgentSession();
    for (let i = 0; i < 30; i++) {
      signal.throwIfAborted();
      await page.waitForTimeout(delay(seed, i));
      await page.locator('main article[aria-busy="false"]').waitFor();
      if (await done.isVisible()) {
        if (!record.studySessionId || (agent && !steps.every((s) => s.usage)))
          throw new Error("missing_evidence");
        record.status = "completed";
        record.origin = agent ? "ai_agent" : "scripted_bot";
        return;
      }
      const menu: string[] = [];
      for (const [key, el] of Object.entries(nodes))
        if ((await el.isVisible()) && (await el.isEnabled())) menu.push(key);
      const sum = menu.includes("answer")
        ? (await nodes.answer.locator("..").innerText()).match(/\d+ \+ \d+/)?.[0] ?? ""
        : "";
      if (agent) {
        let step: { action: string; atMs: number; usage?: Usage; value?: number } | undefined;
        await agentSession.step({
          model: model!,
          menu,
          sum,
          seed,
          signal,
          onUsage: (usage) => {
            step = { action: "invalid", atMs: Date.now() - started, usage };
            steps.push(step);
          },
          onValidated: (verified) => {
            Object.assign(step!, {
              action: verified.action,
              value: verified.action === "answer" ? verified.value : undefined,
            });
          },
          apply: (verified) => act(page, verified, family),
        });
      } else {
        const choice: Choice = blind
          ? holdout(
              family,
              menu,
              steps.map((s) => s.action),
              sum
            )
          : scripted(i, sum);
        if (family === "reactive") {
          const options = menu.filter((action) => !steps.some((s) => s.action === action));
          choice.action = plan.find((a) => options.includes(a)) ?? "";
        }
        if (!menu.includes(choice.action)) throw new Error("unexpected_screen");
        steps.push({ ...choice, atMs: Date.now() - started });
        await act(page, choice, family);
      }
    }
    throw new Error("step_limit");
  } finally {
    record.durationMs = Date.now() - started;
    if (signal.aborted || record.durationMs > 180000) {
      record.status = "timeout";
      record.origin = "unknown";
    }
    await browser.close();
  }
}
mkdirSync("data/runs", { recursive: true, mode: 0o700 });
const mutex = "data/runs/.active";
const fd = openSync(mutex, "wx");
run()
  .catch((error) => {
    record.error = error instanceof Error && /^[a-z_]+$/.test(error.message) ? error.message : "run_failed";
    process.exitCode = 1;
  })
  .finally(() => {
    closeSync(fd);
    unlinkSync(mutex);
    const output = benchmark ? "data/benchmarks/" + benchmark + "/" + family + "-" + seed : "data/runs/" + runId;
    writeFileSync(output + ".json", JSON.stringify(record, null, 2), {
      mode: 0o600,
      flag: "wx",
    });
    console.log({ runId, status: record.status, error: record.error, steps: steps.length });
  });
