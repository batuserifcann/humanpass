/**
 * Empirical live Chromium browser kinematics capture against /research.
 * Measures REAL DOM pointer/mouse/keyboard telemetry produced by:
 *   1) Real Playwright scripted controllers (semantic, pointer, reactive, keyboard)
 *   2) Real local Ollama AI agent (qwen2.5:7b) choosing actions autonomously
 * Exports ONLY anonymized 8 dimensionless features, modality summaries, token counts, and durations
 * (never studySessionId, cookies, grants, or raw x/y coordinates) to research/live-kinematics-evidence.json.
 */
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { STUDY_TASKS, type StudyTaskId } from "@/lib/study/contracts";
import {
  extractKinematicSnapshot,
  type KinematicFeatures,
  type ModalitySummary,
  type RawKinematicEvent,
} from "@/lib/study/kinematics-collector";
import { evaluateHumanAnomaly } from "@/lib/risk/adserp-anomaly";
import { createAgentSession, type Choice, type Usage } from "./runners/agent";
import { act, delay, plan, scripted, tools } from "./runners/scripted";

const origin = "http://127.0.0.1:3115";
const model = process.env.HUMANPASS_LOCAL_MODEL ?? "qwen2.5:7b";

type AnonymizedWindowRecord = {
  scope: StudyTaskId | "full_visit";
  modality: ModalitySummary;
  features: KinematicFeatures;
  evaluation: {
    state: string;
    reasonCode: string;
    riskPercentile: number | null;
    automationScore: number | null;
    hybridScore: number | null;
    topReasons: { feature: string; zScore: number }[];
  };
};

type LiveRunSummary = {
  actorType: "ai_agent" | "scripted_bot";
  controller: string;
  model: string | null;
  provider: string | null;
  seed: number;
  repeatIndex: number;
  completed: boolean;
  stepCount: number;
  verifiedModelCalls: number;
  inputTokens: number;
  outputTokens: number;
  costUSD: 0;
  durationMs: number;
  actions: string[];
  viewportDiagonal: number;
  windows: AnonymizedWindowRecord[];
};

async function measureRun(
  controller: "semantic" | "pointer" | "reactive" | "keyboard" | "agent",
  seed: number,
  repeatIndex: number
): Promise<LiveRunSummary> {
  const isAgent = controller === "agent";
  if (isAgent && process.env.HUMANPASS_LOCAL_INFERENCE !== "free-offline") {
    throw new Error("Set HUMANPASS_LOCAL_INFERENCE=free-offline to run live local AI agent measurement");
  }

  const started = Date.now();
  const signal = AbortSignal.timeout(180_000);
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(15_000);

    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
    );

    // Inject transient in-memory DOM telemetry recorder (never persisted to disk with coordinates)
    await page.addInitScript(() => {
      const w = window as unknown as {
        __hpKinematics?: {
          currentTask: string;
          byTask: Record<string, RawKinematicEvent[]>;
          all: RawKinematicEvent[];
        };
      };
      w.__hpKinematics = {
        currentTask: "consent_gate",
        byTask: { catalog_search: [], synthetic_form: [], sample_vote: [] },
        all: [],
      };
      const normPt = (pt?: string): "mouse" | "touch" | "pen" =>
        pt === "touch" ? "touch" : pt === "pen" ? "pen" : "mouse";
      const record = (ev: RawKinematicEvent) => {
        const store = w.__hpKinematics!;
        store.all.push(ev);
        if (store.byTask[store.currentTask]) {
          store.byTask[store.currentTask].push(ev);
        }
      };
      window.addEventListener(
        "pointermove",
        (e) =>
          record({
            t: performance.now(),
            x: e.clientX,
            y: e.clientY,
            type: "mousemove",
            pointerType: normPt(e.pointerType),
          }),
        { passive: true, capture: true }
      );
      window.addEventListener(
        "pointerdown",
        (e) =>
          record({
            t: performance.now(),
            x: e.clientX,
            y: e.clientY,
            type: "mousedown",
            pointerType: normPt(e.pointerType),
          }),
        { passive: true, capture: true }
      );
      window.addEventListener(
        "pointerup",
        (e) =>
          record({
            t: performance.now(),
            x: e.clientX,
            y: e.clientY,
            type: "mouseup",
            pointerType: normPt(e.pointerType),
          }),
        { passive: true, capture: true }
      );
      window.addEventListener(
        "click",
        (e) =>
          record({
            t: performance.now(),
            x: e.clientX,
            y: e.clientY,
            type: "click",
            detail: e.detail,
          }),
        { passive: true, capture: true }
      );
      window.addEventListener(
        "keydown",
        () =>
          record({
            t: performance.now(),
            x: 0,
            y: 0,
            type: "keydown",
          }),
        { passive: true, capture: true }
      );
    });

    // Track active study task transitions cleanly via /api/research/tasks request body
    page.on("request", async (req) => {
      if (req.url() === origin + "/api/research/tasks" && req.method() === "POST") {
        try {
          const payload = JSON.parse(req.postData() ?? "{}") as { taskId?: string };
          if (payload.taskId) {
            await page
              .evaluate((tid) => {
                const w = window as unknown as { __hpKinematics?: { currentTask: string } };
                if (w.__hpKinematics) w.__hpKinematics.currentTask = tid;
              }, payload.taskId)
              .catch(() => {});
          }
        } catch {
          // ignore
        }
      }
    });

    await page.goto(origin + "/research");
    await page.getByText("Yerel prova · 3 görev").waitFor();
    await page.waitForFunction(
      () => document.querySelector("main article") !== null && document.readyState === "complete"
    );

    const nodes = tools(page);
    const done = page.getByRole("heading", { name: "Örnek oy kaydedildi" });
    const agentSession = createAgentSession();
    const actions: string[] = [];
    const usages: Usage[] = [];
    let completed = false;

    for (let i = 0; i < 30; i++) {
      signal.throwIfAborted();
      await page.waitForTimeout(delay(seed, i));
      await page.locator('main article[aria-busy="false"]').waitFor();
      if (await done.isVisible()) {
        completed = true;
        break;
      }

      const menu: string[] = [];
      for (const [key, el] of Object.entries(nodes)) {
        if ((await el.isVisible()) && (await el.isEnabled())) menu.push(key);
      }
      const sum = menu.includes("answer")
        ? (await nodes.answer.locator("..").innerText()).match(/\d+ \+ \d+/)?.[0] ?? ""
        : "";

      if (isAgent) {
        const res = await agentSession.step({
          model,
          menu,
          sum,
          seed,
          signal,
          onUsage: (u) => usages.push(u),
          apply: (verified) => act(page, verified, controller),
        });
        actions.push(res.choice.action);
      } else {
        const choice: Choice = scripted(i, sum);
        if (controller === "reactive") {
          const options = menu.filter((action) => !actions.includes(action));
          choice.action = plan.find((a) => options.includes(a)) ?? "";
        }
        if (!menu.includes(choice.action)) throw new Error("unexpected_screen");
        actions.push(choice.action);
        await act(page, choice, controller);
      }
    }

    const durationMs = Date.now() - started;
    const viewportDiagonal = Number(Math.hypot(1280, 800).toFixed(4));

    // Extract DOM event arrays and wipe raw coordinates before writing any disk output
    const captured = await page.evaluate(() => {
      const w = window as unknown as {
        __hpKinematics: {
          byTask: Record<string, RawKinematicEvent[]>;
          all: RawKinematicEvent[];
        };
      };
      return { byTask: w.__hpKinematics.byTask, all: w.__hpKinematics.all };
    });

    const scopes: (StudyTaskId | "full_visit")[] = [...STUDY_TASKS, "full_visit"];
    const windows: AnonymizedWindowRecord[] = scopes.map((scope) => {
      const rawEvents = scope === "full_visit" ? captured.all : (captured.byTask[scope] ?? []);
      const snapshot = extractKinematicSnapshot(rawEvents, viewportDiagonal);
      const res = evaluateHumanAnomaly(snapshot.features, snapshot.modality);
      const roundedFeatures = Object.fromEntries(
        Object.entries(snapshot.features).map(([k, v]) => [k, Number(v.toFixed(6))])
      ) as KinematicFeatures;
      return {
        scope,
        modality: snapshot.modality,
        features: roundedFeatures,
        evaluation: {
          state: res.state,
          reasonCode: res.reasonCode,
          riskPercentile: res.riskPercentile,
          automationScore: res.automationScore,
          hybridScore: res.state !== "insufficient_evidence" ? Number(res.hybridScore.toFixed(6)) : null,
          topReasons:
            res.state !== "insufficient_evidence"
              ? res.topExplanations.map((e) => ({ feature: e.feature, zScore: e.zScore }))
              : [],
        },
      };
    });

    return {
      actorType: isAgent ? "ai_agent" : "scripted_bot",
      controller,
      model: isAgent ? model : null,
      provider: isAgent ? "ollama-local" : null,
      seed,
      repeatIndex,
      completed,
      stepCount: actions.length,
      verifiedModelCalls: usages.length,
      inputTokens: usages.reduce((s, u) => s + u.input, 0),
      outputTokens: usages.reduce((s, u) => s + u.output, 0),
      costUSD: 0,
      durationMs,
      actions,
      viewportDiagonal,
      windows,
    };
  } finally {
    await browser.close();
  }
}

async function main() {
  const runs: LiveRunSummary[] = [];
  // 1. All 4 real Playwright scripted bot families (seed = 11)
  for (const bot of ["semantic", "pointer", "reactive", "keyboard"] as const) {
    console.log(`Running live Playwright controller: ${bot} (seed=11)...`);
    runs.push(await measureRun(bot, 11, 1));
  }
  // 2. Real local Ollama qwen2.5:7b AI agent (seed = 11, Run 1 + Repeat Run 2)
  for (const rep of [1, 2]) {
    console.log(`Running live local Ollama AI agent (${model}, seed=11, repeat=${rep})...`);
    runs.push(await measureRun("agent", 11, rep));
  }

  const output = {
    schemaVersion: 1,
    description:
      "Anonymized empirical browser kinematics captured in live Chromium on /research (no raw coordinates, session IDs, cookies, or human PII).",
    environment: {
      viewport: "1280x800",
      browser: "Playwright Chromium headless",
      ollamaEndpoint: "http://127.0.0.1:11434/api/generate",
    },
    runs,
  };

  writeFileSync("research/live-kinematics-evidence.json", JSON.stringify(output, null, 2) + "\n", "utf8");
  console.log("Saved anonymized live kinematics evidence to research/live-kinematics-evidence.json");
  for (const r of runs) {
    const fv = r.windows.find((w) => w.scope === "full_visit")!;
    console.log(
      `  [${r.controller}#${r.repeatIndex}] completed=${r.completed} steps=${r.stepCount} duration=${r.durationMs}ms ` +
        `modality=${fv.modality.primaryModality} state=${fv.evaluation.state} (${fv.evaluation.reasonCode}) pct=${fv.evaluation.riskPercentile}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
