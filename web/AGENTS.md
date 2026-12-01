<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 1. Initial Project Setup

### 1.1 Product Identity

**Name: Zebracat**  
**Tagline: Your private payment partner.**

### 1.2 Icon Libraries

Use these libraries for icons:

```bash
npm i @hugeicons/react @hugeicons/core-free-icons
npm i lucide-react
```

### 1.3 Frontend Design Skills

Install and use these skills while building frontends:

```bash
npx skills add https://github.com/vercel-labs/agent-skills --skill web-design-guidelines
npx skills add https://github.com/anthropics/skills --skill frontend-design
npx skills add Lombiq/Tailwind-Agent-Skills
npx skills add benjitaylor/skills --skill stageshow
```

### 1.4 Design System

Color Palette: C:\Users\kusha\.gemini\antigravity\scratch\supercut-design-system (but i want both light and dark mode in my website)

Fonts: C:\Users\kusha\.gemini\antigravity\scratch\supercut-design-system

### 1.5 Product Features

Features provided by the product:

## 2. Branding & Project Assets

- Use the logo or product icon image from public/ as the navbar logo and favicon.
- If no logo or product icon is available, use the first letter of the product as the logo for the navbar and favicon.
- If designs are provided in /public/inspirations, try to create a UI similar to those inspiration designs.

## 3. Theme Support

- Always make the website support both light and dark themes.
- Provide a theme toggle button in the navbar.
- For dark theme backgrounds, if the prompt does not specify any colors, choose only between:
  - Total black.
  - ChatGPT's dark theme color.
- Do not use any other background color for the dark theme unless specified in the prompt.

## 4. UI/UX Design Guidelines — Avoid AI Design Slop

### 4.1 Strictly Avoid These AI Design Patterns

Do NOT use the following design patterns:

1. Arrows on every button — Don't append arrow icons to every button or CTA. Use icons only when they communicate a meaningful action.
2. Little dots between words — Avoid unnecessary decorative dots or separators between navigation items, headings, labels, and text.
3. Overused eyebrows — Avoid the repetitive pattern of small uppercase, letter-spaced labels above every heading.
4. Cream backgrounds everywhere — Don't default to cream, beige, off-white, or warm neutral backgrounds for every project. Choose colors according to the product's identity.
5. One italic word in every headline — Avoid the predictable AI-generated headline pattern where one word is italicized for visual emphasis.
6. Unnecessary sparkle icons — Don't use sparkle icons (✨) as generic decoration or as a default indicator for AI-powered features.
7. Everything inside a card — Don't put every section, feature, statistic, or piece of content inside a rounded card. Use open layouts, typography, spacing, dividers, and backgrounds to establish hierarchy.
8. Overusing the word "quiet" — Avoid generic design descriptions and marketing copy such as "quietly powerful", "quiet luxury", and similar AI-generated expressions.
9. Unnecessary numbered sections — Don't number every section (01, 02, 03...) just to make a website appear sophisticated.
10. Pulsing green dots — Avoid decorative green status indicators with continuous pulse animations unless they represent actual real-time status.
11. Blurry glows behind the hero — Don't automatically add blurred gradient blobs, glowing orbs, radial gradients, or ambient light effects behind hero sections.
12. Instrument Serif everywhere — Don't default to Instrument Serif or any other trendy editorial serif font. Typography must match the product's identity.
13. Colored left borders — Avoid adding colored left borders to every card, feature block, or content section as a shortcut for visual hierarchy.
14. Three icon cards in a row — Avoid the predictable three-column layout containing an icon, heading, and short description repeated three times.
15. Pills above every headline — Don't automatically place a rounded badge, category label, or pill above every heading.
16. Overusing the word "real" — Avoid meaningless marketing phrases such as "real insights", "real results", "real intelligence", and "real-time" when they don't communicate a verifiable capability.
17. Made-up statistics — NEVER invent metrics, customer counts, performance numbers, testimonials, conversion rates, or business claims. Use only verified data or clearly identified illustrative placeholders.
18. Two-word sentences everywhere — Avoid excessive fragmented copy, artificial punchlines, and repetitive short sentences designed to imitate startup landing pages.
19. Sections fading in on scroll — Don't apply fade-in, slide-up, reveal, or stagger animations to every section. Animations must be purposeful and restrained.
20. Dithering and unnecessary visual noise — Avoid dithering, grain overlays, excessive textures, noise effects, and other decorative treatments without a clear visual purpose.
21. Overuse of the word "seamless" — Avoid using the word "seamless" to describe integrations or user experiences. This term has become a cliché in the AI industry.