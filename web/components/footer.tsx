import Image from "next/image";
import Link from "next/link";

const FOOTER_LINKS = [
  { label: "Payments", href: "#payments", external: false },
  { label: "Interactive Flow", href: "#walkthrough", external: false },
  { label: "Architecture", href: "#architecture", external: false },
  {
    label: "QDay Explorer",
    href: "https://explorer-test.qday.info/",
    external: true,
  },
  {
    label: "Testnet Faucet",
    href: "https://faucet.qday.info/en",
    external: true,
  },
];

export function Footer() {
  return (
    <footer className="border-t border-[var(--border)] py-12">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-6 sm:flex-row sm:items-center sm:justify-between sm:px-10">
        <div className="flex items-center gap-3">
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
          {FOOTER_LINKS.map((item) =>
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
              <a
                key={item.label}
                href={item.href}
                className="text-[14px] text-[var(--fg-muted)] transition-colors duration-150 hover:text-[var(--fg)]"
              >
                {item.label}
              </a>
            )
          )}
        </nav>
      </div>
    </footer>
  );
}
