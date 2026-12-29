"use client";

import { useState, type ComponentProps } from "react";
import { Verification } from "@/app/research/Verification";

type Question = ComponentProps<typeof Verification>["question"];

const orderQuestion: Question = {
  kind: "order",
  prompt: "Order",
  options: ["Box", "Table", "Mirror"],
  count: 3,
};

const accessibleQuestion: Question = {
  kind: "accessible",
  prompt: "Select",
  options: ["Box", "Table", "Mirror"],
  count: 1,
};

export default function CheckV2Page() {
  const [question, setQuestion] = useState<Question>(orderQuestion);
  const [remaining, setRemaining] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<"idle" | "success" | "cancelled">("idle");

  function handleSubmit(): void {
    if (question.kind === "accessible") {
      setOutcome("success");
      return;
    }
    setRemaining((current) => current - 1);
    setError("Try again");
  }

  function handleAlternative(): void {
    setQuestion(accessibleQuestion);
    setError(null);
  }

  function handleCancel(): void {
    setOutcome("cancelled");
  }

  if (outcome !== "idle") {
    return (
      <main>
        <p role="status">
          {outcome === "success" ? "Verification succeeded" : "Cancelled"}
        </p>
      </main>
    );
  }

  return (
    <main>
      <Verification
        question={question}
        remaining={remaining}
        busy={false}
        error={error}
        onSubmit={handleSubmit}
        onAlternative={handleAlternative}
        onCancel={handleCancel}
      />
    </main>
  );
}
