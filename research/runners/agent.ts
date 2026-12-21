// Only an operator-supplied local (zero-cost) model is supported. No paid transport.
export const prompt =
  "Complete the three synthetic HumanPass tasks. Choose the next tool from the visible menu. Return only JSON with action (tool name). For answer include a numeric value equal to the sum.";
export type Choice = { action: string; value?: number };
export type Usage = { input: number; output: number; costUSD: number };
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
export async function decide(model: string, menu: string[], sum: string, seed: number, signal: AbortSignal) {
  if (!/^[a-zA-Z0-9_.:-]{1,100}$/.test(model) || /cloud/i.test(model))
    throw new Error("local_model_required");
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
      prompt: prompt + "\n" + JSON.stringify({ menu, sum }),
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
