"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";

import { WalletConnect } from "@/components/wallet-connect";

const PRIMARY_LINKS = [
  { href: "/demo", label: "Demo" },
  { href: "/verify", label: "Doğrula" },
  { href: "/status", label: "Durum" },
  { href: "/developers", label: "Developers" },
];

const DROPDOWN_LINKS = [
  { href: "/vote", label: "Oylama" },
  { href: "/rewards", label: "Ödüller" },
];

const SECONDARY_LINKS = [{ href: "/simulator", label: "Simülatör" }];

function DropdownMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (open) {
      document.addEventListener("keydown", handleKeyDown);
      return () => document.removeEventListener("keydown", handleKeyDown);
    }
  }, [open]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className={clsx(
          "inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold transition-all",
          open
            ? "bg-text-primary text-white shadow-sm"
            : "text-text-secondary hover:bg-white hover:text-text-primary"
        )}
        aria-expanded={open}
        aria-controls="use-cases-dropdown"
        onClick={() => setOpen((v) => !v)}
      >
        Kullanım Alanları
        <svg
          className={clsx(
            "h-3.5 w-3.5 transition-transform duration-150",
            open && "rotate-180"
          )}
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 4.5L6 8l3.5-3.5" />
        </svg>
      </button>

      {open && (
        <div
          id="use-cases-dropdown"
          role="menu"
          className="absolute left-0 top-full z-50 mt-2 min-w-[13rem] rounded-2xl border border-surface-border bg-white/95 p-2 shadow-card backdrop-blur-xl animate-fade-in"
        >
          {DROPDOWN_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              role="menuitem"
              className="block rounded-xl px-4 py-3 text-sm font-semibold text-text-secondary transition-colors hover:bg-surface-secondary hover:text-text-primary"
              onClick={() => setOpen(false)}
            >
              {link.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function Nav() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => { setHydrated(true); }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-black/10 bg-[#fbf8f1]/82 backdrop-blur-2xl">
      <nav
        className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6"
        aria-label="Global navigation"
        data-hydrated={hydrated}
      >
        <Link
          href="/"
          className="group inline-flex items-center gap-3 text-lg font-black tracking-tight text-text-primary"
          onClick={() => setMobileOpen(false)}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-text-primary bg-text-primary text-xs font-black text-white shadow-sm">
            HP
          </span>
          <span>HumanPass</span>
        </Link>

        <div className="hidden items-center gap-1 lg:flex">
          {PRIMARY_LINKS.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={clsx(
                  "rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                  isActive
                    ? "bg-text-primary text-white shadow-sm"
                    : "text-text-secondary hover:bg-white hover:text-text-primary"
                )}
              >
                {link.label}
              </Link>
            );
          })}
          <DropdownMenu />
        </div>

        <div className="hidden lg:block">
          <WalletConnect />
        </div>

        <button
          type="button"
          className="btn-secondary lg:hidden"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          onClick={() => setMobileOpen((v) => !v)}
        >
          Menü
        </button>
      </nav>

      {mobileOpen && (
        <div id="mobile-nav" className="mx-auto max-w-7xl px-4 pb-4 lg:hidden sm:px-6">
          <div className="premium-panel flex flex-col gap-4 p-4">
            <div className="grid gap-1">
              {PRIMARY_LINKS.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={clsx(
                      "rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                      isActive
                        ? "bg-text-primary text-white"
                        : "text-text-secondary hover:bg-surface-secondary hover:text-text-primary"
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>

            <div className="grid gap-1">
              <span className="px-3 py-1 text-xs font-semibold uppercase tracking-wider text-text-muted">
                Kullanım Alanları
              </span>
              {DROPDOWN_LINKS.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={clsx(
                      "rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                      isActive
                        ? "bg-text-primary text-white"
                        : "text-text-secondary hover:bg-surface-secondary hover:text-text-primary"
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>

            <div className="grid gap-1 border-t border-surface-border pt-3">
              <span className="px-3 py-1 text-xs font-semibold uppercase tracking-wider text-text-muted">
                Daha Fazla
              </span>
              {SECONDARY_LINKS.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={clsx(
                      "rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                      isActive
                        ? "bg-text-primary text-white"
                        : "text-text-secondary hover:bg-surface-secondary hover:text-text-primary"
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>

            <div className="border-t border-surface-border pt-3">
              <WalletConnect />
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
