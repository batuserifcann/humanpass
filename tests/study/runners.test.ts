import { afterEach, expect, it, vi } from "vitest";
import { buildAgentContext, createAgentSession, decide, validateChoice } from "@/research/runners/agent";
import { holdout, reserved } from "@/research/runners/holdout";
import { controllers, delay, scripted } from "@/research/runners/scripted";

afterEach(() => {
  vi.restoreAllMocks();
});

function ollamaReply(response: unknown, overrides: Record<string, unknown> = {}) {
  return new Response(
    JSON.stringify({
      model: "qwen2.5:7b",
      done: true,
      prompt_eval_count: 120,
      eval_count: 25,
      response: typeof response === "string" ? response : JSON.stringify(response),
      ...overrides,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

function readPromptContext(callBody: BodyInit | null | undefined) {
  const parsed = JSON.parse(String(callBody)) as { prompt: string };
  const lines = parsed.prompt.split("\n");
  return JSON.parse(lines[lines.length - 1]) as {
    menu: string[];
    history: string[];
    sum: string;
    wrongAnswers?: number[];
  };
}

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
  expect(() => validateChoice(null as unknown as { action: string }, ["answer"], usage)).toThrow("invalid_tool");
  for (const change of [{ input: 0 }, { costUSD: 0.01 }, { output: NaN }])
    expect(() =>
      validateChoice({ action: "answer", value: 4 }, ["answer"], { ...usage, ...change })
    ).toThrow();
});

it("reserves two different planners without training-family overlap", () => {
  for (const name of reserved) expect(controllers).not.toContain(name);
  const history = ["consent", "begin", "code_M42", "search", "select_M42"];
  const menu = ["color_Mavi", "quantity_2", "submit"];
  expect(holdout("goal-stack", menu, history, "").action).toBe("quantity_2");
  expect(holdout("screen-state", menu, history, "").action).toBe("color_Mavi");
  expect(() => holdout("semantic", menu, history, "")).toThrow();
});

it("isolates action history per agent session without cross-run leakage", async () => {
  const contexts: { session: string; history: string[] }[] = [];
  let active = "";
  const replies = [
    { reason: "consent", action: "consent", value: 0 },
    { reason: "begin", action: "begin", value: 0 },
    { reason: "consent", action: "consent", value: 0 },
    { reason: "code_M42", action: "code_M42", value: 0 },
  ];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const ctx = readPromptContext(init?.body);
    contexts.push({ session: active, history: ctx.history });
    return ollamaReply(replies.shift()!);
  });

  const signal = AbortSignal.timeout(5_000);
  const sessionA = createAgentSession();
  const sessionB = createAgentSession();

  active = "A";
  await sessionA.step({
    model: "qwen2.5:7b",
    menu: ["consent"],
    sum: "",
    seed: 11,
    signal,
    apply: () => {},
  });
  await sessionA.step({
    model: "qwen2.5:7b",
    menu: ["consent", "begin"],
    sum: "",
    seed: 11,
    signal,
    apply: () => {},
  });

  active = "B";
  await sessionB.step({
    model: "qwen2.5:7b",
    menu: ["consent"],
    sum: "",
    seed: 11,
    signal,
    apply: () => {},
  });

  active = "A";
  await sessionA.step({
    model: "qwen2.5:7b",
    menu: ["code_M42", "search"],
    sum: "",
    seed: 11,
    signal,
    apply: () => {},
  });

  expect(contexts).toEqual([
    { session: "A", history: [] },
    { session: "A", history: ["consent"] },
    { session: "B", history: [] },
    { session: "A", history: ["begin", "consent"] },
  ]);
  expect(sessionA.history.map((s) => s.action)).toEqual(["consent", "begin", "code_M42"]);
  expect(sessionB.history.map((s) => s.action)).toEqual(["consent"]);
});

it("records only validated and successfully applied actions into session history", async () => {
  const signal = AbortSignal.timeout(5_000);
  const session = createAgentSession();
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(ollamaReply("{broken-json"))
    .mockResolvedValueOnce(ollamaReply({ reason: "hallucinated", action: "vote", value: 0 }))
    .mockResolvedValueOnce(ollamaReply({ reason: "consent", action: "consent", value: 0 }))
    .mockResolvedValueOnce(ollamaReply({ reason: "consent", action: "consent", value: 0 }))
    .mockResolvedValueOnce(ollamaReply({ reason: "begin", action: "begin", value: 0 }));

  const usages: number[] = [];
  await expect(
    session.step({
      model: "qwen2.5:7b",
      menu: ["consent"],
      sum: "",
      seed: 11,
      signal,
      onUsage: (u) => usages.push(u.input),
      apply: () => {},
    })
  ).rejects.toThrow();
  expect(usages).toEqual([120]);
  expect(session.history).toEqual([]);

  await expect(
    session.step({
      model: "qwen2.5:7b",
      menu: ["consent"],
      sum: "",
      seed: 11,
      signal,
      apply: () => {},
    })
  ).rejects.toThrow("invalid_tool");
  expect(session.history).toEqual([]);

  await expect(
    session.step({
      model: "qwen2.5:7b",
      menu: ["consent"],
      sum: "",
      seed: 11,
      signal,
      apply: () => {
        throw new Error("hidden");
      },
    })
  ).rejects.toThrow("hidden");
  expect(session.history).toEqual([]);

  await session.step({
    model: "qwen2.5:7b",
    menu: ["consent"],
    sum: "",
    seed: 11,
    signal,
    apply: () => {},
  });
  await session.step({
    model: "qwen2.5:7b",
    menu: ["consent", "begin"],
    sum: "",
    seed: 11,
    signal,
    apply: () => {},
  });

  expect(readPromptContext(fetchSpy.mock.calls[3][1]?.body).history).toEqual([]);
  expect(readPromptContext(fetchSpy.mock.calls[4][1]?.body).history).toEqual(["consent"]);
  expect(session.history.map((s) => s.action)).toEqual(["consent", "begin"]);
});

it("keeps answer selectable after wrong math guesses and tracks wrongAnswers across retries", async () => {
  const signal = AbortSignal.timeout(5_000);
  const session = createAgentSession();
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(ollamaReply({ reason: "vote", action: "vote", value: 0 }))
    .mockResolvedValueOnce(ollamaReply({ reason: "first try", action: "answer", value: 9 }))
    .mockResolvedValueOnce(ollamaReply({ reason: "second try", action: "answer", value: 10 }))
    .mockResolvedValueOnce(ollamaReply({ reason: "third try", action: "answer", value: 11 }));

  await session.step({
    model: "qwen2.5:7b",
    menu: ["library_A", "vote"],
    sum: "",
    seed: 11,
    signal,
    apply: () => {},
  });

  for (const expectedWrong of [undefined, [9], [9, 10]]) {
    await session.step({
      model: "qwen2.5:7b",
      menu: ["answer"],
      sum: "4 + 7",
      seed: 11,
      signal,
      apply: () => {},
    });
    const callIndex = expectedWrong === undefined ? 1 : expectedWrong.length + 1;
    const ctx = readPromptContext(fetchSpy.mock.calls[callIndex][1]?.body);
    expect(ctx.history).not.toContain("answer");
    expect(ctx.history).toEqual(["vote"]);
    expect(ctx.wrongAnswers).toEqual(expectedWrong);
  }

  expect(
    buildAgentContext(
      ["answer"],
      "4 + 7",
      [
        { action: "consent" },
        { action: "vote" },
        { action: "answer", value: 9 },
        { action: "answer", value: 9 },
        { action: "answer", value: 10 },
      ]
    )
  ).toEqual({
    menu: ["answer"],
    history: ["vote", "consent"],
    sum: "4 + 7",
    wrongAnswers: [9, 10],
  });
});

it("enforces local-only model names and response model verification in decide", async () => {
  const signal = AbortSignal.timeout(5_000);
  await expect(decide("qwen2.5:cloud", ["consent"], "", 11, signal)).rejects.toThrow("local_model_required");
  await expect(decide("bad model!", ["consent"], "", 11, signal)).rejects.toThrow("local_model_required");

  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(ollamaReply({ action: "consent" }, { model: "other:7b" }));
  await expect(decide("qwen2.5:7b", ["consent"], "", 11, signal)).rejects.toThrow("model_mismatch");
});
