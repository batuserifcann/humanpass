// Only an operator-supplied local (zero-cost) model is supported. No paid transport.
export const prompt =
  'Complete the three synthetic HumanPass tasks. Given {menu, history, sum}, return JSON with keys reason, action, value. First in reason (under 12 words), list which items in menu are not in history. Then in action, output one exact string from menu not in history (if multiple, pick an item containing "_" first). Set value to the integer sum when sum is non-empty, otherwise 0.';
export type Choice = { action: string; value?: number };
export type Usage = { input: number; output: number; costUSD: number };
const sessionHistory: string[] = [];
export function validateChoice(choice: Choice, menu: string[], usage: Usage) {
  if (usage.costUSD !== 0 || ![usage.input, usage.output].every((n) => Number.isSafeInteger(n) && n > 0))
    throw new Error("usage_or_budget");
  if (
    !menu.includes(choice.action) ||
    (choice.action === "answer" &&
      (!Number.isInteger(choice.value) || Number(choice.value) < 0 || Number(choice.value) > 99))
  )
    throw new Error("invalid_tool");
}
export async function decide(
  model: string,
  menu: string[],
  sum: string,
  seed: number,
  signal: AbortSignal,
  past?: string[]
) {
  if (!/^[a-zA-Z0-9_.:-]{1,100}$/.test(model) || /cloud/i.test(model))
    throw new Error("local_model_required");
  const history = past ?? sessionHistory;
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
      prompt: prompt + "\n" + JSON.stringify({ menu, history, sum }),
    }),
  });
  if (!response.ok) throw new Error("local_provider");
  const data = await response.json();
  if (!data.done || data.model !== model) throw new Error("model_mismatch");
  const raw = data.response as string;
  if (!past) {
    try {
      const parsed = JSON.parse(raw) as { action?: unknown };
      if (typeof parsed?.action === "string") sessionHistory.push(parsed.action);
    } catch {
      // Invalid JSON is surfaced and recorded by the caller.
    }
  }
  return {
    usage: { input: data.prompt_eval_count, output: data.eval_count, costUSD: 0 },
    raw,
  };
}
