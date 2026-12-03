"use client";

import { useMemo } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { UserIcon } from "@hugeicons/core-free-icons";

interface StrokeSpec {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  layer: number;
  accent?: boolean;
  width: number;
}

/** Deterministic PRNG so SSR and client hydration produce identical SVGs. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateCircleStrokes(seed: number, count: number): StrokeSpec[] {
  const rand = mulberry32(seed);
  const strokes: StrokeSpec[] = [];
  for (let i = 0; i < count; i++) {
    // Sample inside radius 38 around center (44, 44)
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * 36;
    const cx = 44 + Math.cos(angle) * radius;
    const cy = 44 + Math.sin(angle) * radius;
    const dir = rand() * Math.PI;
    const len = 3.5 + rand() * 5.5;
    const dx = Math.cos(dir) * (len / 2);
    const dy = Math.sin(dir) * (len / 2);
    strokes.push({
      x1: Number((cx - dx).toFixed(2)),
      y1: Number((cy - dy).toFixed(2)),
      x2: Number((cx + dx).toFixed(2)),
      y2: Number((cy + dy).toFixed(2)),
      layer: i % 4,
      accent: i % 11 === 0,
      width: Number((1.2 + rand() * 0.9).toFixed(2)),
    });
  }
  return strokes;
}

function generateRectStrokes(seed: number, count: number): StrokeSpec[] {
  const rand = mulberry32(seed);
  const strokes: StrokeSpec[] = [];
  for (let i = 0; i < count; i++) {
    const cx = 10 + rand() * 140;
    const cy = 10 + rand() * 64;
    // Predominantly vertical / slightly slanted strokes matching the sketch
    const dir = Math.PI / 2 + (rand() - 0.5) * 0.55;
    const len = 6 + rand() * 9;
    const dx = Math.cos(dir) * (len / 2);
    const dy = Math.sin(dir) * (len / 2);
    strokes.push({
      x1: Number((cx - dx).toFixed(2)),
      y1: Number((cy - dy).toFixed(2)),
      x2: Number((cx + dx).toFixed(2)),
      y2: Number((cy + dy).toFixed(2)),
      layer: i % 4,
      accent: i % 12 === 0,
      width: Number((1.3 + rand() * 0.9).toFixed(2)),
    });
  }
  return strokes;
}

function ScrambledCircle({ seed, clipId }: { seed: number; clipId: string }) {
  const strokes = useMemo(() => generateCircleStrokes(seed, 72), [seed]);

  return (
    <div
      aria-hidden="true"
      className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-subtle)] sm:h-20 sm:w-20"
    >
      <svg
        viewBox="0 0 88 88"
        className="h-full w-full overflow-hidden rounded-full text-[var(--fg)]"
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="44" cy="44" r="40" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          {[0, 1, 2, 3].map((layer) => (
            <g key={layer} className={`zc-scramble-layer-${layer}`}>
              {strokes
                .filter((s) => s.layer === layer)
                .map((s, idx) => (
                  <line
                    key={idx}
                    x1={s.x1}
                    y1={s.y1}
                    x2={s.x2}
                    y2={s.y2}
                    stroke={s.accent ? "var(--accent)" : "currentColor"}
                    strokeWidth={s.width}
                    strokeLinecap="round"
                    strokeOpacity={s.accent ? 0.85 : 0.72}
                  />
                ))}
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

function ScrambledBox({ seed, clipId }: { seed: number; clipId: string }) {
  const strokes = useMemo(() => generateRectStrokes(seed, 108), [seed]);

  return (
    <div
      aria-hidden="true"
      className="relative flex h-12 w-24 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] sm:h-20 sm:w-40"
    >
      <svg
        viewBox="0 0 160 84"
        className="h-full w-full overflow-hidden rounded-[9px] text-[var(--fg)]"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="4" y="4" width="152" height="76" rx="6" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          {[0, 1, 2, 3].map((layer) => (
            <g key={layer} className={`zc-scramble-layer-${layer}`}>
              {strokes
                .filter((s) => s.layer === layer)
                .map((s, idx) => (
                  <line
                    key={idx}
                    x1={s.x1}
                    y1={s.y1}
                    x2={s.x2}
                    y2={s.y2}
                    stroke={s.accent ? "var(--accent)" : "currentColor"}
                    strokeWidth={s.width}
                    strokeLinecap="round"
                    strokeOpacity={s.accent ? 0.85 : 0.72}
                  />
                ))}
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

function DashedConnector({
  accent = false,
  delay = false,
}: {
  accent?: boolean;
  delay?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="relative flex flex-1 items-center px-1 sm:px-3"
    >
      <svg
        viewBox="0 0 160 16"
        preserveAspectRatio="none"
        className="h-4 w-full overflow-visible"
      >
        <line
          x1="0"
          y1="8"
          x2="160"
          y2="8"
          stroke={accent ? "var(--accent)" : "var(--fg-muted)"}
          strokeOpacity={accent ? 0.45 : 0.45}
          strokeWidth="1.75"
          strokeDasharray="6 6"
          strokeLinecap="round"
          className="zc-dash-flow"
        />
      </svg>
      <span
        className={`zc-travel-dot pointer-events-none absolute top-1/2 left-1 h-2 w-2 -translate-y-1/2 rounded-full sm:left-3 ${
          accent
            ? "bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]"
            : "bg-[var(--fg)]"
        } ${delay ? "zc-travel-dot-delayed" : ""}`}
      />
    </div>
  );
}

export function PrivacyComparisonSection() {
  return (
    <section
      id="comparison"
      aria-label="Normal transactions versus transactions with Zebracat"
      className="border-t border-[var(--border)] py-16 sm:py-24 lg:py-28"
    >
      <div className="mx-auto max-w-[1040px] px-4 sm:px-6 lg:px-10">
        <div className="space-y-6 sm:space-y-8">
          {/* Row 1: Normal Transactions */}
          <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-7 sm:px-10 sm:py-10">
            <div className="mb-7 flex flex-wrap items-center justify-between gap-2 sm:mb-9">
              <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[var(--fg)] sm:text-[22px]">
                Normal Transactions
              </h2>
              <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--fg-muted)] sm:text-[12px]">
                Public &amp; Visible
              </span>
            </div>

            <div className="flex items-center justify-between">
              {/* Alice */}
              <div className="flex flex-col items-center gap-2">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--fg)] sm:h-20 sm:w-20">
                  <HugeiconsIcon
                    icon={UserIcon}
                    size={26}
                    strokeWidth={1.6}
                    color="currentColor"
                    aria-hidden="true"
                    className="h-6 w-6 sm:h-8 sm:w-8"
                  />
                </div>
                <span className="text-[13px] font-medium text-[var(--fg)] sm:text-[15px]">
                  Alice
                </span>
              </div>

              <DashedConnector />

              {/* $100 visible amount */}
              <div className="flex flex-col items-center gap-2">
                <div className="flex h-12 w-24 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:h-20 sm:w-40">
                  <span className="font-mono text-[18px] font-medium tabular-nums tracking-[-0.02em] text-[var(--fg)] sm:text-[26px]">
                    $100
                  </span>
                </div>
                <span className="text-[11px] text-[var(--fg-muted)] sm:text-[12px]">
                  Exposed Amount
                </span>
              </div>

              <DashedConnector delay />

              {/* Bob */}
              <div className="flex flex-col items-center gap-2">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--fg)] sm:h-20 sm:w-20">
                  <HugeiconsIcon
                    icon={UserIcon}
                    size={26}
                    strokeWidth={1.6}
                    color="currentColor"
                    aria-hidden="true"
                    className="h-6 w-6 sm:h-8 sm:w-8"
                  />
                </div>
                <span className="text-[13px] font-medium text-[var(--fg)] sm:text-[15px]">
                  Bob
                </span>
              </div>
            </div>
          </div>

          {/* Row 2: Transactions with Zebracat */}
          <div className="rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-7 sm:px-10 sm:py-10">
            <div className="mb-7 flex flex-wrap items-center justify-between gap-2 sm:mb-9">
              <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[var(--fg)] sm:text-[22px]">
                Transactions with <span translate="no">Zebracat</span>
              </h2>
              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)] sm:text-[12px]">
                Private &amp; Encrypted
              </span>
            </div>

            <div className="flex items-center justify-between">
              {/* Scrambled Sender */}
              <div className="flex flex-col items-center gap-2">
                <ScrambledCircle seed={104729} clipId="zc-sender-clip" />
                <span className="text-[13px] font-medium text-[var(--fg-muted)] sm:text-[15px]">
                  Hidden
                </span>
              </div>

              <DashedConnector accent />

              {/* Scrambled Amount */}
              <div className="flex flex-col items-center gap-2">
                <ScrambledBox seed={224737} clipId="zc-amount-clip" />
                <span className="text-[11px] text-[var(--fg-muted)] sm:text-[12px]">
                  Hidden Amount
                </span>
              </div>

              <DashedConnector accent delay />

              {/* Scrambled Recipient */}
              <div className="flex flex-col items-center gap-2">
                <ScrambledCircle seed={350377} clipId="zc-recipient-clip" />
                <span className="text-[13px] font-medium text-[var(--fg-muted)] sm:text-[15px]">
                  Hidden
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
