import { GROUPS, type Group } from "@/lib/risk/v2/quality";
import { hasKeys } from "@/lib/study/fields";

export type Rule = {
  weight: number;
  low: number;
  high: number;
  direction: "below" | "above";
};

export type Policy = {
  version: string;
  lowBelow: number;
  highAt: number;
  flagAt: number;
  historyCap: number;
  rules: Readonly<Record<Group, Rule | null>>;
};

const POLICY_KEYS = ["version", "lowBelow", "highAt", "flagAt", "historyCap", "rules"] as const;
const RULE_KEYS = ["weight", "low", "high", "direction"] as const;

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parseRule(raw: unknown): Rule | null | undefined {
  if (raw === null) return null;
  if (!hasKeys(raw, RULE_KEYS)) return undefined;

  const { weight, low, high, direction } = raw;
  if (!finite(weight) || !finite(low) || !finite(high)) return undefined;
  if (weight <= 0 || low >= high) return undefined;
  if (direction !== "below" && direction !== "above") return undefined;

  return { weight, low, high, direction };
}

export function parsePolicy(raw: unknown): Policy | null {
  if (!hasKeys(raw, POLICY_KEYS) || raw.version !== "lab-v2-1") return null;

  const { lowBelow, highAt, flagAt, historyCap, rules: rawRules } = raw;
  if (!finite(lowBelow) || !finite(highAt) || !finite(flagAt) || !finite(historyCap)) return null;
  if (!(0 < lowBelow && lowBelow < highAt && highAt < 1)) return null;
  if (!(0 < flagAt && flagAt <= 1)) return null;
  if (!(historyCap >= 0 && historyCap <= 0.1)) return null;
  if (!hasKeys(rawRules, GROUPS)) return null;

  const movement = parseRule(rawRules.movement);
  const contact = parseRule(rawRules.contact);
  const keyboard = parseRule(rawRules.keyboard);
  const scroll = parseRule(rawRules.scroll);
  const timing = parseRule(rawRules.timing);
  const sequence = parseRule(rawRules.sequence);
  if (
    movement === undefined
    || contact === undefined
    || keyboard === undefined
    || scroll === undefined
    || timing === undefined
    || sequence === undefined
  ) {
    return null;
  }

  const rules: Record<Group, Rule | null> = {
    movement,
    contact,
    keyboard,
    scroll,
    timing,
    sequence,
  };

  let total = 0;
  let enabled = 0;
  for (const group of GROUPS) {
    const rule = rules[group];
    if (rule !== null) {
      total += rule.weight;
      enabled += 1;
    }
  }
  if (enabled === 0 || !Number.isFinite(total)) return null;

  for (const rule of Object.values(rules)) {
    if (rule !== null) Object.freeze(rule);
  }
  Object.freeze(rules);

  return Object.freeze({
    version: "lab-v2-1",
    lowBelow,
    highAt,
    flagAt,
    historyCap,
    rules,
  });
}

// Deneysel sentetik kıyaslama (benchmark) varsayımlarıdır; kalibrasyon iddiası yoktur.
// Her bağımsız grup tek bir ölçüme bağlı doğrusal rampa kullanır; canlı kodla bağlantısı yoktur.
// movement varsayımı: speed (diagonals/s, diyagonal/s) ölçümü için above 3..8 rampası.
// contact varsayımı: pressMeanMs ölçümü için below 15..70 rampası.
// keyboard varsayımı: keyMeanMs ölçümü için below 25..100 rampası.
// scroll varsayımı: scrollSpeed (viewport/s) ölçümü için above 4..12 rampası.
// timing varsayımı: reactionMs ölçümü için below 40..180 rampası.
// sequence varsayımı: transitionMs ölçümü için below 15..100 rampası.
function createLabPolicy(): Policy {
  const policy = parsePolicy({
    version: "lab-v2-1",
    lowBelow: 0.35,
    highAt: 0.7,
    flagAt: 0.5,
    historyCap: 0.05,
    rules: {
      movement: { weight: 1, low: 3, high: 8, direction: "above" },
      contact: { weight: 1, low: 15, high: 70, direction: "below" },
      keyboard: { weight: 1, low: 25, high: 100, direction: "below" },
      scroll: { weight: 1, low: 4, high: 12, direction: "above" },
      timing: { weight: 1, low: 40, high: 180, direction: "below" },
      sequence: { weight: 1, low: 15, high: 100, direction: "below" },
    },
  });
  if (policy === null) throw new Error("Geçersiz deneysel politika varsayılanları");
  return policy;
}

export const LAB_POLICY: Policy = createLabPolicy();

export function ruleValue(rule: Rule, value: number): number | null {
  if (!Number.isFinite(value) || value < 0) return null;
  if (!Number.isFinite(rule.low) || !Number.isFinite(rule.high) || rule.low >= rule.high) return null;

  const ratio = rule.direction === "above"
    ? (value - rule.low) / (rule.high - rule.low)
    : (rule.high - value) / (rule.high - rule.low);
  if (Number.isNaN(ratio)) return null;

  return Math.min(1, Math.max(0, ratio));
}
