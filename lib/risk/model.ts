import { hasKeys, isObject } from "@/lib/study/fields";
import { FEATURE_NAMES, FEATURE_VERSION, type LogisticModel, type RiskPolicy } from "./types";

const version = (s: unknown) => typeof s === "string" && /^[A-Za-z0-9._-]{1,64}$/.test(s);

function vector(v: unknown): v is number[] {
  return Array.isArray(v) && v.length === FEATURE_NAMES.length && v.every(Number.isFinite);
}

function model(value: unknown): value is LogisticModel {
  return hasKeys(value, ["version", "featureVersion", "featureNames", "mean", "scale", "weights", "intercept"])
    && version(value.version) && value.version !== "rules-v1"
    && value.featureVersion === FEATURE_VERSION
    && JSON.stringify(value.featureNames) === JSON.stringify(FEATURE_NAMES)
    && vector(value.mean) && vector(value.weights) && vector(value.scale)
    && value.scale.every((n) => n > 0) && Number.isFinite(value.intercept);
}

// The server supplies one immutable JSON artifact. Never fall back to rules on a bad export.
export function loadPolicy(json: string | undefined): RiskPolicy | null {
  if (!json) return null;
  try {
    const value: unknown = JSON.parse(json);
    if (!isObject(value)) return null;
    const { version: id, lowBelow, verifyAt, mode } = value;
    const fields = ["version", "lowBelow", "verifyAt", "mode"];
    if (typeof id !== "string" || !version(id) || typeof lowBelow !== "number"
      || typeof verifyAt !== "number" || !(0 <= lowBelow && lowBelow <= verifyAt && verifyAt <= 1)) return null;
    if (mode === "rules-v1" && hasKeys(value, fields)) return { mode, version: id, lowBelow, verifyAt };
    if (mode === "logistic" && hasKeys(value, [...fields, "model"]) && model(value.model)) {
      return { mode, version: id, lowBelow, verifyAt, model: value.model };
    }
  } catch {
    return null;
  }
  return null;
}

export function infer(model: LogisticModel, values: readonly number[]): number | null {
  const z = values.reduce((sum, value, i) =>
    sum + ((value - model.mean[i]) / model.scale[i]) * model.weights[i], model.intercept);
  if (!Number.isFinite(z)) return null;
  const exp = Math.exp(-Math.abs(z));
  return z >= 0 ? 1 / (1 + exp) : exp / (1 + exp);
}
