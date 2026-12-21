import "./study.css";
import type { ReactNode } from "react";

export default function ResearchLayout({children}: {children:ReactNode}) {
  return <main className="study">
    <header><span><i/> HumanPass &nbsp; / &nbsp; Araştırma</span><span>Protokol 01</span></header>
    {children}
  </main>;
}
