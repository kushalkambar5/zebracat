"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Moon02Icon, Sun03Icon } from "@hugeicons/core-free-icons";
import { useTheme } from "./theme-provider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)]/70 text-[var(--fg)] backdrop-blur-sm transition-[transform,background-color,border-color,color] duration-150 ease-out hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] active:scale-[0.96]"
    >
      <span
        aria-hidden="true"
        className="theme-icon-moon pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <HugeiconsIcon
          icon={Moon02Icon}
          size={18}
          strokeWidth={1.6}
          color="currentColor"
        />
      </span>
      <span
        aria-hidden="true"
        className="theme-icon-sun pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <HugeiconsIcon
          icon={Sun03Icon}
          size={18}
          strokeWidth={1.6}
          color="currentColor"
        />
      </span>
    </button>
  );
}
