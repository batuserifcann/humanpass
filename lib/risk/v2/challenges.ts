import type { StudyTaskId } from "@/lib/study/contracts";
import type { Method } from "@/lib/study/measurement-contract";

export type ChallengeKind = "context" | "order" | "logic" | "interaction" | "accessible" | "math";

export type ChallengeContext = {
  taskId: StudyTaskId;
  band: "low" | "medium" | "high" | null;
  method: Method;
  product: "kalem" | "kitap" | "defter" | null;
};

export type Challenge = {
  question: { kind: ChallengeKind; prompt: string; options: string[]; count: number };
  answer: string[];
};

type Next = (upperExclusive: number) => number;

export function chooseKind(ctx: ChallengeContext): ChallengeKind {
  if (ctx.method === "keyboard" || ctx.method === "unknown") return "accessible";
  if (ctx.band === "high") return "order";
  if (ctx.product !== null) return "context";
  if (ctx.taskId === "sample_vote" || (ctx.band !== "medium" && ctx.method !== "pen")) return "interaction";
  return "logic";
}

function shuffled(items: readonly string[], next: Next): string[] {
  let pool = [...items];
  const out: string[] = [];
  while (pool.length > 0) {
    const index = next(pool.length);
    const picked = pool[index];
    if (picked === undefined) break;
    out.push(picked);
    pool = [...pool.slice(0, index), ...pool.slice(index + 1)];
  }
  return out;
}

function single(kind: ChallengeKind, prompt: string, answer: string, rest: string[], next: Next): Challenge {
  return { question: { kind, prompt, options: shuffled([answer, ...rest], next), count: 1 }, answer: [answer] };
}

export function makeChallenge(ctx: ChallengeContext, kind: ChallengeKind, draw: Next): Challenge | null {
  const next: Next = (n) => {
    const value = draw(n);
    return Number.isInteger(value) && value >= 0 && value < n ? value : 0;
  };

  if (kind === "context") {
    if (ctx.product === null) return null;
    const others = ["kalem", "kitap", "defter", "silgi"].filter((item) => item !== ctx.product);
    const prompt = `Bağlam ipucu: aradığınız ürün ${ctx.product}. Lütfen bu ürünü seçin.`;
    return single(kind, prompt, ctx.product, shuffled(others, next).slice(0, 2), next);
  }
  if (kind === "order") {
    const pool = shuffled(["Ayna", "Defter", "Kutu", "Masa", "Silgi"], next).slice(0, 3);
    const ordered = [...pool].sort((a, b) => a.localeCompare(b, "tr"));
    const prompt = "Seçenekleri alfabetik sırayla A'dan Z'ye doğru seçin.";
    return { question: { kind, prompt, options: shuffled(pool, next), count: 3 }, answer: ordered };
  }
  if (kind === "logic") {
    const low = next(20) + 2;
    const prompt = `${low} ile ${low + 2} arasındaki tam sayı hangisidir?`;
    return single(kind, prompt, String(low + 1), [String(low - 1), String(low + 3)], next);
  }
  if (kind === "math") {
    const a = next(8) + 2;
    const b = next(8) + 2;
    const sum = a + b;
    const offsets = shuffled(["-1", "1", "2", "3"], next).slice(0, 2).map(Number);
    const rest = offsets.map((off) => String(sum + off));
    return single(kind, `${a} ile ${b} sayılarının toplamı kaçtır?`, String(sum), rest, next);
  }
  if (kind === "interaction") {
    const pool = shuffled(["Mavi buton", "Yeşil buton", "Sarı buton", "Mor buton"], next);
    const [target = ""] = pool;
    return single(kind, `Hedef düğme: ${target}. Adı yazan düğmeyi seçin.`, target, pool.slice(1, 3), next);
  }
  const pool = shuffled(["mavi", "yeşil", "sarı", "kırmızı", "mor"], next);
  const [target = ""] = pool;
  return single(kind, `Eşdeğer metni birebir seçin: "${target}"`, target, pool.slice(1, 3), next);
}

export function matchesAnswer(expected: readonly string[], received: unknown): boolean {
  if (!Array.isArray(received) || expected.length === 0) return false;
  const list: unknown[] = received;
  if (list.length !== expected.length) return false;
  const strings: string[] = [];
  for (const item of list) {
    if (typeof item !== "string" || item.trim().length === 0) return false;
    strings.push(item);
  }
  if (new Set(strings).size !== strings.length) return false;
  return expected.every((value, index) => strings[index] === value);
}
