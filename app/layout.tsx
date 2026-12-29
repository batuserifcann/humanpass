import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HumanPass · Research",
  description: "Controlled web automation and operation-bound verification lab",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
