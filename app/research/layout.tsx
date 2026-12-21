import { digest } from "@/lib/study/operation";
import { loadPolicy } from "@/lib/risk/model";
import { VisitProvider } from "./visit";
import "./study.css";
import type { ReactNode } from "react";

// The running lab supplies the policy and phase after the production build.
export const dynamic = "force-dynamic";

export default function ResearchLayout({ children }: { children: ReactNode }) {
  return (
    <main
      className="study"
      data-blind={process.env.HUMANPASS_BLIND === "1" ? "yes" : "no"}
      data-phase={process.env.HUMANPASS_STUDY_PHASE ?? "rehearsal"}
      data-policy={loadPolicy(process.env.HUMANPASS_RISK_POLICY)?.version}
      data-lock={digest(process.env.HUMANPASS_RISK_POLICY ?? "")}
    >
      <header>
        <span>
          <i /> HumanPass &nbsp; / &nbsp; Araştırma
        </span>
        <span>Protokol 01</span>
      </header>
      <VisitProvider>{children}</VisitProvider>
    </main>
  );
}
