import type { Choice } from "./agent";

// Two reserved controllers. One follows screen-specific transitions. The other
// builds a plan backwards from goal dependencies and consumes available tools.
export const reserved = ["screen-state", "goal-stack"] as const;
const dependencies: Record<string, string[]> = {
  vote: ["library_A"],
  library_A: ["submit"],
  submit: ["quantity_2", "color_Mavi"],
  quantity_2: ["select_M42"],
  color_Mavi: ["select_M42"],
  select_M42: ["search"],
  search: ["code_M42"],
  code_M42: ["begin"],
  begin: ["consent"],
};
function goal(key: string, done: Set<string>): string {
  for (const required of dependencies[key] ?? []) if (!done.has(required)) return goal(required, done);
  return key;
}
export function holdout(family: string, menu: string[], history: string[], sum: string): Choice {
  const done = new Set(history);
  if (menu.includes("answer")) {
    const [a, b] = sum.split("+").map(Number);
    return { action: "answer", value: a + b };
  }
  if (family === "goal-stack") return { action: goal("vote", done) };
  if (family !== "screen-state") throw new Error("unknown_holdout");
  const has = (action: string) => menu.includes(action);
  if (has("consent")) return { action: has("begin") ? "begin" : "consent" };
  if (has("code_M42"))
    return { action: has("select_M42") ? "select_M42" : done.has("code_M42") ? "search" : "code_M42" };
  if (has("submit"))
    return {
      action: !done.has("color_Mavi") ? "color_Mavi" : done.has("quantity_2") ? "submit" : "quantity_2",
    };
  return { action: has("vote") ? "vote" : "library_A" };
}
