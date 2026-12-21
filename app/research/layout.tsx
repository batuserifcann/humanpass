import { loadPolicy } from "@/lib/risk/model";
import "./study.css";
import type { ReactNode } from "react";

export default function ResearchLayout({children}: {children:ReactNode}) {
  return <main className="study" data-blind={process.env.HUMANPASS_BLIND==="1"?"yes":"no"}
    data-policy={loadPolicy(process.env.HUMANPASS_RISK_POLICY)?.version}>
    <header><span><i/> HumanPass &nbsp; / &nbsp; Araştırma</span><span>Protokol 01</span></header>
    {children}
  </main>;
}
