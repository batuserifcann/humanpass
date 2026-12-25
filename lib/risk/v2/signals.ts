import { contactFeatures, scrollFeatures } from "./contact";
import type { FrozenEvidence } from "./evidence";
import { motionFeatures } from "./motion";
import type { Facts, Group, GroupFact } from "./quality";
import { keyboardFeatures, timingFeatures } from "./rhythm";

type SignalValues = Record<Group, number | null>;

const emptyValues = (): SignalValues => ({
  movement: null,
  contact: null,
  keyboard: null,
  scroll: null,
  timing: null,
  sequence: null,
});

export function deriveSignals(
  e: FrozenEvidence
): { facts: Facts | null; values: SignalValues } {
  if (e.metrics === null) {
    return { facts: null, values: emptyValues() };
  }

  const metrics = e.metrics;
  const motion = motionFeatures(metrics, e.activeMoveBuckets);
  const contact = contactFeatures(metrics);
  const keyboard = keyboardFeatures(metrics, e.keyIntervals);
  const scroll = scrollFeatures(metrics);
  const timing = timingFeatures(metrics, e.visibleMs);

  const transitions = Math.max(
    0,
    Math.min(e.transitionCount, Math.max(0, e.independentActions - 1))
  );
  const sequenceStatus: GroupFact["status"] =
    metrics.transitionMs.status === "measured" && transitions === 0
      ? "insufficient"
      : metrics.transitionMs.status;
  const sequence: GroupFact = {
    status: sequenceStatus,
    n: transitions,
    source: "sequence",
  };

  const timingFact: GroupFact =
    e.independentActions <= 1 && contact.fact.status === "measured"
      ? { ...timing.fact, source: "contact" }
      : timing.fact;

  return {
    facts: {
      movement: motion.fact,
      contact: contact.fact,
      keyboard: keyboard.fact,
      scroll: scroll.fact,
      timing: timingFact,
      sequence,
    },
    values: {
      movement: metrics.speed.value,
      contact: metrics.pressMeanMs.value,
      keyboard: metrics.keyMeanMs.value,
      scroll: metrics.scrollSpeed.value,
      timing: metrics.reactionMs.value,
      sequence: metrics.transitionMs.value,
    },
  };
}
