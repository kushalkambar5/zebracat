"use client";

import { useMemo } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { UserIcon } from "@hugeicons/core-free-icons";

interface DotSpec {
  cx: number;
  cy: number;
  r: number;
  layer: number;
  accent: boolean;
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

/** Evenly spread hexagonal dot grid clipped cleanly inside the circle. */
function generateCircleDots(seed: number): DotSpec[] {
  const rand = mulberry32(seed);
  const dots: DotSpec[] = [];
  const spacingX = 7.4;
  const spacingY = 6.5;
  const center = 44;
  const maxRadius = 35;

  let rowIdx = 0;
  for (let y = center - maxRadius; y <= center + maxRadius; y += spacingY) {
    const offsetX = rowIdx % 2 === 0 ? 0 : spacingX / 2;
    for (
      let x = center - maxRadius - spacingX;
      x <= center + maxRadius + spacingX;
      x += spacingX
    ) {
      const px = x + offsetX;
      const dx = px - center;
      const dy = y - center;
      if (dx * dx + dy * dy <= maxRadius * maxRadius) {
        dots.push({
          cx: Number(px.toFixed(2)),
          cy: Number(y.toFixed(2)),
          r: Number((1.45 + rand() * 0.45).toFixed(2)),
          layer: Math.floor(rand() * 4),
          accent: rand() < 0.14,
        });
      }
    }
    rowIdx++;
  }
  return dots;
}

/** Evenly spread dot grid inside the rounded amount box. */
function generateRectDots(seed: number): DotSpec[] {
  const rand = mulberry32(seed);
  const dots: DotSpec[] = [];
  const cols = 16;
  const rows = 8;
  const padX = 13;
  const padY = 12;
  const stepX = (160 - padX * 2) / (cols - 1);
  const stepY = (84 - padY * 2) / (rows - 1);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = padX + c * stepX;
      const cy = padY + r * stepY;
      dots.push({
        cx: Number(cx.toFixed(2)),
        cy: Number(cy.toFixed(2)),
        r: Number((1.5 + rand() * 0.45).toFixed(2)),
        layer: Math.floor(rand() * 4),
        accent: rand() < 0.14,
      });
    }
  }
  return dots;
}

function ScrambledCircle({ seed, clipId }: { seed: number; clipId: string }) {
  const dots = useMemo(() => generateCircleDots(seed), [seed]);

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
              {dots
                .filter((d) => d.layer === layer)
                .map((d, idx) => (
                  <circle
                    key={idx}
                    cx={d.cx}
                    cy={d.cy}
                    r={d.r}
                    fill={d.accent ? "var(--accent)" : "currentColor"}
                    fillOpacity={d.accent ? 0.85 : 0.72}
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
  const dots = useMemo(() => generateRectDots(seed), [seed]);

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
              {dots
                .filter((d) => d.layer === layer)
                .map((d, idx) => (
                  <circle
                    key={idx}
                    cx={d.cx}
                    cy={d.cy}
                    r={d.r}
                    fill={d.accent ? "var(--accent)" : "currentColor"}
                    fillOpacity={d.accent ? 0.85 : 0.72}
                  />
                ))}
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

function DashedConnector({ accent = false }: { accent?: boolean }) {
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
          strokeOpacity={0.45}
          strokeWidth="1.75"
          strokeDasharray="6 6"
          strokeLinecap="round"
          className="zc-dash-flow"
        />
      </svg>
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
                  Exposed Amount & Token
                </span>
              </div>

              <DashedConnector />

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
                  Hidden Amount &amp; Token
                </span>
              </div>

              <DashedConnector accent />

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
