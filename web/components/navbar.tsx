"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Menu01Icon } from "@hugeicons/core-free-icons";
import { useConnection } from "wagmi";
import { useMounted } from "./app-shell";
import { ConnectWalletButton } from "./connect-wallet-button";
import { ThemeToggle } from "./theme-toggle";

const LANDING_LINKS = [
  { label: "Shielded Flows", href: "#flows" },
  { label: "Interactive Flow", href: "#walkthrough" },
  { label: "Architecture", href: "#architecture" },
  { label: "Features", href: "#features" },
  { label: "Network", href: "#network" },
];

const APP_LINKS = [
  { label: "Dashboard", href: "/app" },
  { label: "Send", href: "/send" },
  { label: "Receive", href: "/receive" },
  { label: "Activity", href: "/activity" },
  { label: "Verify", href: "/verify" },
];

export function Navbar() {
  const pathname = usePathname();
  const mounted = useMounted();
  const { address, isConnected } = useConnection();
  const isLanding = pathname === "/";
  const walletConnected = mounted && isConnected && Boolean(address);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 24);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const navItems = isLanding ? LANDING_LINKS : APP_LINKS;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-200 ease-out ${
        scrolled || mobileOpen || !isLanding
          ? "border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-between px-6 sm:px-10">
        <Link
          href="/"
          className="inline-flex items-center gap-3 rounded-[8px] py-1 pr-2 text-[var(--fg)] transition-opacity duration-150 hover:opacity-80"
        >
          <Image
            src="/logo.png"
            alt="Zebracat"
            width={36}
            height={36}
            priority
            className="h-9 w-9 object-contain"
          />
          <span
            translate="no"
            className="text-[17px] font-medium tracking-[-0.02em]"
          >
            Zebracat
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 md:flex"
        >
          {navItems.map((item) => {
            const active = !isLanding && pathname === item.href;
            return isLanding ? (
              <a
                key={item.href}
                href={item.href}
                className="text-[14px] font-medium text-[var(--fg-muted)] transition-colors duration-150 hover:text-[var(--fg)]"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`text-[14px] font-medium transition-colors duration-150 ${
                  active
                    ? "text-[var(--fg)] underline decoration-[var(--accent)] decoration-2 underline-offset-8"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <div className="flex items-center gap-2.5 pl-1">
            {isLanding && walletConnected ? (
              <Link
                href="/app"
                className="inline-flex h-10 items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg)]/80 px-4 text-[14px] font-medium text-[var(--fg)] transition-[background-color,border-color] duration-150 hover:bg-[var(--bg-subtle)]"
              >
                Launch App
              </Link>
            ) : null}
            <ThemeToggle />
            <ConnectWalletButton />
          </div>
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)]/70 text-[var(--fg)] backdrop-blur-sm transition-[transform,background-color,border-color] duration-150 ease-out hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] active:scale-[0.96]"
          >
            <HugeiconsIcon
              icon={mobileOpen ? Cancel01Icon : Menu01Icon}
              size={18}
              strokeWidth={1.6}
              color="currentColor"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div
          id="mobile-nav-panel"
          className="border-t border-[var(--border)] bg-[var(--bg)] px-6 py-5 overscroll-contain md:hidden"
        >
          <nav
            aria-label="Mobile navigation"
            className="flex flex-col divide-y divide-[var(--border)]"
          >
            {navItems.map((item) =>
              isLanding ? (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center text-[15px] font-medium text-[var(--fg)] transition-colors duration-150 hover:text-[var(--fg-muted)]"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[44px] items-center text-[15px] font-medium transition-colors duration-150 ${
                    pathname === item.href
                      ? "text-[var(--fg)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {item.label}
                </Link>
              )
            )}
            {isLanding && walletConnected ? (
              <Link
                href="/app"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center text-[15px] font-medium text-[var(--accent)]"
              >
                Launch App
              </Link>
            ) : null}
          </nav>
          <div className="mt-4 pt-2">
            <ConnectWalletButton
              fullWidth
              onAction={() => setMobileOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </header>
  );
}
