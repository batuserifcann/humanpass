import { expect, it } from "vitest";
import { validateChoice } from "@/research/runners/agent";
import { delay, scripted } from "@/research/runners/scripted";

it("replays scripted choices with a stable seed", () => {
  const run = () =>
    Array.from({ length: 11 }, (_, i) => [scripted(i, i === 10 ? "2 + 3" : ""), delay(13, i)]);
  expect(run()).toEqual(run());
  expect(run()[10][0]).toMatchObject({ action: "answer", value: 5 });
  expect(() => scripted(31, "")).toThrow();
});
it("rejects unsupported tools, missing token records and any paid inference", () => {
  const usage = { input: 1, output: 1, costUSD: 0 };
  expect(() => validateChoice({ action: "answer", value: 4 }, ["answer"], usage)).not.toThrow();
  expect(() => validateChoice({ action: "navigate" }, ["answer"], usage)).toThrow();
  for (const change of [{ input: 0 }, { costUSD: 0.01 }, { output: NaN }])
    expect(() =>
      validateChoice({ action: "answer", value: 4 }, ["answer"], { ...usage, ...change })
    ).toThrow();
});

import { holdout, reserved } from "@/research/runners/holdout";
import { controllers } from "@/research/runners/scripted";
it("reserves two different planners without training-family overlap", () => {
  for (const name of reserved) expect(controllers).not.toContain(name);
  const history = ["consent", "begin", "code_M42", "search", "select_M42"];
  const menu = ["color_Mavi", "quantity_2", "submit"];
  expect(holdout("goal-stack", menu, history, "").action).toBe("quantity_2");
  expect(holdout("screen-state", menu, history, "").action).toBe("color_Mavi");
  expect(() => holdout("semantic", menu, history, "")).toThrow();
});
