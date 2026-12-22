// Only an operator-supplied local (zero-cost) model is supported. No paid transport.
export const prompt =
  'Complete the three synthetic HumanPass tasks. Given {menu, history, sum}, return JSON with keys reason, action, value. First in reason (under 12 words), list which items in menu are not in history. Then in action, output one exact string from menu not in history (if multiple, pick an item containing "_" first). When sum is non-empty, add the two integers in sum for value (never repeat wrongAnswers), otherwise 0.';
export type Choice = { action: string; value?: number };
export type Usage = { input: number; output: number; costUSD: number };

export function validateChoice(choice: Choice, menu: string[], usage: Usage) {
  if (usage.costUSD !== 0 || ![usage.input, usage.output].every((n) => Number.isSafeInteger(n) && n > 0))
    throw new Error("usage_or_budget");
  if (
    !choice ||
    typeof choice !== "object" ||
    typeof choice.action !== "string" ||
    !menu.includes(choice.action) ||
    (choice.action === "answer" &&
      (!Number.isInteger(choice.value) || Number(choice.value) < 0 || Number(choice.value) > 99))
  )
    throw new Error("invalid_tool");
}

export function buildAgentContext(menu: string[], sum: string, past: readonly Choice[] = []) {
  const history: string[] = [];
  const wrongAnswers: number[] = [];
  for (let i = past.length - 1; i >= 0; i--) {
    const step = past[i];
    if (step.action === "answer") {
      if (typeof step.value === "number" && Number.isInteger(step.value) && !wrongAnswers.includes(step.value))
        wrongAnswers.unshift(step.value);
    } else if (step.action && step.action !== "invalid" && !history.includes(step.action)) {
      history.push(step.action);
    }
  }
  return wrongAnswers.length > 0 ? { menu, history, sum, wrongAnswers } : { menu, history, sum };
}

export async function decide(
  model: string,
  menu: string[],
  sum: string,
  seed: number,
  signal: AbortSignal,
  past: readonly Choice[] = []
) {
  if (!/^[a-zA-Z0-9_.:-]{1,100}$/.test(model) || /cloud/i.test(model))
    throw new Error("local_model_required");
  const context = buildAgentContext(menu, sum, past);
  const response = await fetch("http://127.0.0.1:11434/api/generate", {
    method: "POST",
    redirect: "error",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      options: { seed, num_predict: 80, temperature: 0 },
      prompt: prompt + "\n" + JSON.stringify(context),
    }),
  });
  if (!response.ok) throw new Error("local_provider");
  const data = await response.json();
  if (!data.done || data.model !== model) throw new Error("model_mismatch");
  return {
    usage: { input: data.prompt_eval_count, output: data.eval_count, costUSD: 0 },
    raw: data.response as string,
  };
}

export function createAgentSession() {
  const applied: Choice[] = [];
  return {
    get history(): readonly Choice[] {
      return applied;
    },
    async step(options: {
      model: string;
      menu: string[];
      sum: string;
      seed: number;
      signal: AbortSignal;
      onUsage?: (usage: Usage) => void;
      onValidated?: (choice: Choice) => void;
      apply: (choice: Choice) => Promise<void> | void;
    }): Promise<{ choice: Choice; usage: Usage }> {
      const { model, menu, sum, seed, signal, onUsage, onValidated, apply } = options;
      const { usage, raw } = await decide(model, menu, sum, seed, signal, applied);
      onUsage?.(usage);
      const parsed = JSON.parse(raw) as Choice;
      validateChoice(parsed, menu, usage);
      const choice: Choice =
        parsed.action === "answer" ? { action: parsed.action, value: parsed.value } : { action: parsed.action };
      onValidated?.(choice);
      await apply(choice);
      applied.push(choice);
      return { choice, usage };
    },
  };
}
