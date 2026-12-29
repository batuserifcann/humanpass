"use client";

import { createContext, useContext, useRef, type ReactNode, type RefObject } from "react";

// Keep the visible visit pinned through client navigation, without persisting an ID in browser storage.
const Visit = createContext<RefObject<string | null> | null>(null);

export function VisitProvider({ children }: { children: ReactNode }) {
  const visit = useRef<string | null>(null);
  return <Visit.Provider value={visit}>{children}</Visit.Provider>;
}

export function useVisit() {
  const visit = useContext(Visit);
  if (!visit) throw new Error("Missing visit context.");
  return visit;
}
