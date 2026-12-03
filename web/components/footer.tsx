"use client";

import Image from "next/image";
import Link from "next/link";
import { useConnection } from "wagmi";
import { useMounted } from "./app-shell";

const FOOTER_LINKS = [
  { label: "Dashboard", href: "/app", external: false, route: true },
  { label: "Send", href: "/send", external: false, route: true },
  { label: "Receive", href: "/receive", external: false, route: true },
  { label: "Activity", href: "/activity", external: false, route: true },
  { label: "Verify", href: "/verify", external: false, route: true },
  {
    label: "QDay Explorer",
    href: "https://explorer-test.qday.info/",
    external: true,
    route: false,
  },
  {
    label: "Testnet Faucet",
    href: "https://faucet.qday.info/en",
    external: true,
    route: false,
  },
];

export function Footer() {
  const mounted = useMounted();
  const { address, isConnected } = useConnection();
  const walletConnected = mounted && isConnected && Boolean(address);
  const visibleLinks = FOOTER_LINKS.filter(
    (item) => item.external || walletConnected
  );

  return (
    <footer className="border-t border-[var(--border)] py-10 sm:py-12">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[var(--fg)]"
          >
            <Image
              src="/logo.png"
              alt="Zebracat"
              width={28}
              height={28}
              className="h-7 w-7 object-contain"
            />
            <span
              translate="no"
              className="text-[15px] font-medium tracking-[-0.015em]"
            >
              Zebracat
            </span>
          </Link>
          <span className="text-[14px] text-[var(--fg-muted)]">
            Your private payment partner.
          </span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-6 gap-y-2"
        >
          {visibleLinks.map((item) =>
            item.external ? (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[14px] text-[var(--fg-muted)] transition-colors duration-150 hover:text-[var(--fg)]"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.label}
                href={item.href}
                className="text-[14px] text-[var(--fg-muted)] transition-colors duration-150 hover:text-[var(--fg)]"
              >
                {item.label}
              </Link>
            )
          )}
        </nav>
      </div>
    </footer>
  );
}
