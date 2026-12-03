"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  CheckmarkBadge01Icon,
  Clock01Icon,
  Home01Icon,
  Menu01Icon,
  QrCodeIcon,
  SentIcon,
} from "@hugeicons/core-free-icons";
import { useConnection } from "wagmi";
import { useMounted } from "./app-shell";
import { ConnectWalletButton } from "./connect-wallet-button";
import { ThemeToggle } from "./theme-toggle";

const LANDING_LINKS = [
  { label: "Private Flows", href: "#flows" },
  { label: "Interactive Flow", href: "#walkthrough" },
  { label: "Architecture", href: "#architecture" },
  { label: "Features", href: "#features" },
  { label: "Network", href: "#network" },
];

const APP_LINKS = [
  { label: "Dashboard", href: "/app", icon: Home01Icon },
  { label: "Send", href: "/send", icon: SentIcon },
  { label: "Receive", href: "/receive", icon: QrCodeIcon },
  { label: "Activity", href: "/activity", icon: Clock01Icon },
  { label: "Verify", href: "/verify", icon: CheckmarkBadge01Icon },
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
    <>
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-200 ease-out ${
          scrolled || mobileOpen || !isLanding
            ? "border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-md"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:h-20 sm:px-6 lg:px-10">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2.5 rounded-[8px] py-1 pr-2 text-[var(--fg)] transition-opacity duration-150 hover:opacity-80 sm:gap-3"
          >
            <Image
              src="/logo.png"
              alt="Zebracat"
              width={36}
              height={36}
              priority
              className="h-8 w-8 object-contain sm:h-9 sm:w-9"
            />
            <span
              translate="no"
              className="text-[16px] font-medium tracking-[-0.02em] sm:text-[17px]"
            >
              Zebracat
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className={`hidden items-center gap-5 xl:gap-6 ${
              isLanding ? "lg:flex" : "md:flex"
            }`}
          >
            {navItems.map((item) => {
              const active = !isLanding && pathname === item.href;
              return isLanding ? (
                <a
                  key={item.href}
                  href={item.href}
                  className="whitespace-nowrap text-[14px] font-medium text-[var(--fg-muted)] transition-colors duration-150 hover:text-[var(--fg)]"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`whitespace-nowrap text-[14px] font-medium transition-colors duration-150 ${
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
                  className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg)]/80 px-4 text-[14px] font-medium text-[var(--fg)] transition-[background-color,border-color] duration-150 hover:bg-[var(--bg-subtle)]"
                >
                  Launch App
                </Link>
              ) : null}
              <ThemeToggle />
              <ConnectWalletButton />
            </div>
          </nav>

          {isLanding ? (
            <div className="flex items-center gap-2 lg:hidden">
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
          ) : (
            <div className="flex items-center gap-2 md:hidden">
              <ThemeToggle />
              <ConnectWalletButton />
            </div>
          )}
        </div>

        {isLanding && mobileOpen ? (
          <div
            id="mobile-nav-panel"
            className="max-h-[calc(100svh-4rem)] overflow-y-auto border-t border-[var(--border)] bg-[var(--bg)] px-4 py-5 overscroll-contain sm:px-6 lg:hidden"
          >
            <nav
              aria-label="Mobile navigation"
              className="flex flex-col divide-y divide-[var(--border)]"
            >
              {LANDING_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center text-[15px] font-medium text-[var(--fg)] transition-colors duration-150 hover:text-[var(--fg-muted)]"
                >
                  {item.label}
                </a>
              ))}
              {walletConnected ? (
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

      {!isLanding ? (
        <nav
          aria-label="Bottom navigation"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg)]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
        >
          <div className="grid grid-cols-5">
            {APP_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors duration-150 ${
                    active
                      ? "text-[var(--fg)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 top-0 h-[2px] rounded-full bg-[var(--accent)]"
                    />
                  ) : null}
                  <HugeiconsIcon
                    icon={item.icon}
                    size={20}
                    strokeWidth={active ? 1.9 : 1.6}
                    color="currentColor"
                    aria-hidden="true"
                    className={active ? "text-[var(--accent)]" : undefined}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}
    </>
  );
}
