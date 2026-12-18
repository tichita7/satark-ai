# Satark AI — Design Reference & Token Documentation

This document records the screen mappings, extracted design tokens, reusable component patterns, and discrepancies discovered from inspecting `design-reference/` (exported from Google Stitch).

> **Note:** `design-reference/` is treated as strictly read-only and excluded from production builds.

---

## 1. Screen Mappings

### Desktop Screens

| Directory | Files | Target Screen / Route | Notes |
| --- | --- | --- | --- |
| `design-reference/landing-page/` | `code.html`, `landing-page-ss.png` | Landing Page (`/`) | Full marketing & overview landing page with hero gradient, illustrative example card, 6 scam category cards, 3-step workflow, privacy/awareness cards, shared header & footer. |
| `design-reference/analysis-workspace/` | `code.html`, `analysis-workspace-ss.png` | Scam Analysis Workspace (`/analyze`) | Text / Screenshot / URL input tabs, guest access badge, sample prompts sidebar, language selector, privacy notice. |
| `design-reference/analysis-results/` | `code.html`, `analysis-results-ss.png` | Analysis Results (`/results`) | Risk banner (High Risk / Insufficient Evidence / No Obvious Warning Signs), listen-to-summary button, warning signs, official advisories, next-step actions, reporting helplines (`1930`, `cybercrime.gov.in`, `sancharsaathi.gov.in`), AI disclaimer. |
| `design-reference/awareness-centre/` | `code.html`, `awareness-centre-ss.png` | Scam Awareness Centre (`/awareness`) | Search bar, 7 category filter chips, 6 educational guide cards grid. |
| `design-reference/awareness-article/` | `code.html`, `awareness-article-ss.png` | Awareness Guide Article (`/awareness/[slug]`) | Long-form guide layout, golden-rule callout, sidebar CTA & official I4C reference card. |
| `design-reference/analysis-history/` | `code.html`, `analysis-history-ss.png` | Analysis History (`/history`) | Opt-in local history banner & toggle, search & risk filter chips, record rows with delete/clear actions, empty state. |
| `design-reference/settings/` | `code.html`, `settings.png` | Settings & Preferences (`/settings`) | Language selector, Light/Dark mode segmented toggle, accessibility checkboxes (larger reading text, auto-play voice), opt-in history & delete data controls. |
| `design-reference/login/` | `code.html`, `login.png` | Optional Account Sign-in (`/login`) | Minimal header (logo + theme toggle), centered card with Sign in / Create account tabs, guest bypass CTA, security disclaimer footer. |

### Mobile Screens (`design-reference/mobile/`)

The `mobile/` HTML files are **not** ordered by filename numbering. Mapped by inspecting actual HTML content against `design-reference/mobile/mobile.png` (left to right):

| File | Screenshot Position in `mobile.png` | Actual Screen | Key Elements |
| --- | --- | --- | --- |
| `design-reference/mobile/code.html` | 1st screen (far left) | **Mobile Analysis Results** | Top bar with `← New check` and `Listen` button; High Risk banner; Warning signs card; I4C/MHA Advisory card; What to do now card; disclaimer; 4-tab bottom nav (`Analyze` active). |
| `design-reference/mobile/code (2).html` | 2nd screen | **Mobile Scam Awareness Guides** | Mobile top header (`Satark AI` + `EN \| हिंदी` + theme button); `Scam awareness guides` title; search input; stacked guide cards; 4-tab bottom nav (`Guides` active). |
| `design-reference/mobile/code (3).html` | 3rd screen | **Mobile Home / Landing Page** | Mobile top header; mint-to-blue hero section; illustrative example card; 2x3 quick scam category grid; `1930` Cybercrime Helpline card; 4-tab bottom nav (`Home` active). |
| *(No HTML file present)* | 4th screen (far right) | **Mobile Analysis Workspace ("Check a message")** | Visible in `mobile.png` only: mobile top header; Text/Image/URL tabs; textarea; Result language select; `Analyze message` CTA; privacy tip; 4-tab bottom nav (`Analyze` active). |

---

## 2. Extracted Design Tokens

### Color Palette (Light & Dark Themes)

| Token | Light Mode | Dark Mode | Usage |
| --- | --- | --- | --- |
| `--color-brand-teal` | `#005B57` | `#005B57` | Brand identity primary teal |
| `--color-brand-navy` | `#0F172A` | `#0F172A` | Brand identity deep navy |
| `--color-accent` | `#14B8A6` | `#14B8A6` | Brand mint accent |
| `--color-primary` | `#005B57` | `#5EEAD4` | Primary CTA, active nav text, links |
| `--color-on-primary` | `#FFFFFF` | `#042F2E` | Text/icons on primary background |
| `--color-primary-container` | `#CCFBF1` | `#115E59` | Tinted primary container |
| `--color-on-primary-container` | `#004D49` | `#CCFBF1` | Text on primary container |
| `--color-secondary` | `#0F172A` | `#CBD5E1` | Secondary emphasis |
| `--color-secondary-container` | `#E2E8F0` | `#1E293B` | Secondary button container (`Sign in`) |
| `--color-on-secondary-container` | `#0F172A` | `#E2E8F0` | Text on secondary container |
| `--color-background` / `--color-surface` | `#F8FAFC` | `#0B1120` | Page background |
| `--color-surface-container-lowest` | `#FFFFFF` | `#0F172A` | Cards, header, footer, inputs |
| `--color-surface-container-low` | `#F1F5F9` | `#131C31` | Subtle section/banner backgrounds, dark header/footer |
| `--color-surface-container` | `#E2E8F0` | `#1E293B` | Active nav pill, tab strip background |
| `--color-surface-container-high` | `#CBD5E1` | `#334155` | Elevated hover / active tab surface |
| `--color-on-surface` | `#0F172A` | `#F1F5F9` | Headings & primary body text |
| `--color-on-surface-variant` | `#475569` | `#94A3B8` | Secondary body text, subtitles, muted labels |
| `--color-outline` | `#64748B` | `#64748B` | Strong borders / dividers |
| `--color-outline-variant` | `#E2E8F0` | `#1E293B` | Card, header, and input borders |
| `--color-hero-mint` | `#ECFDF5` | `#062C2B` | Hero gradient start |
| `--color-info-bg` | `#E0F2FE` | `#0C4A6E` | Hero gradient end / info banner background |
| `--color-on-info-bg` | `#0C4A6E` | `#E0F2FE` | Text on info background |
| `--color-error` | `#B91C1A` | `#FCA5A5` | Error / high-risk accent |
| `--color-error-container` | `#FEE2E2` | `#7F1D1D` | High-risk banner/badge surface |
| `--color-on-error-container` | `#991B1B` | `#FEE2E2` | Text on high-risk surface |
| `--color-warning` | `#B45309` | `#FCD34D` | Caution / insufficient evidence accent |
| `--color-warning-container` | `#FEF3C7` | `#78350F` | Caution badge/banner surface |
| `--color-on-warning-container` | `#78350F` | `#FEF3C7` | Text on caution surface |
| `--color-safe` | `#15803D` | `#86EFAC` | Safe action / no-warning-signs accent |
| `--color-safe-container` | `#DCFCE7` | `#14532D` | Safe container surface |
| `--color-on-safe-container` | `#14532D` | `#DCFCE7` | Text on safe container |

Category badge/icon surface tokens (`cat-purple`, `cat-teal`, `cat-blue`, `cat-orange`, `cat-pink`, `cat-indigo`) are also defined for both light and dark modes.

### Typography Scale & Font Families

| Role | Font Family | Weights |
| --- | --- | --- |
| Display / Headline | `Plus Jakarta Sans` | 600, 700 |
| Title / Body / Label | `Inter` | 400, 500, 600, 700 |
| Hindi / Devanagari | `Noto Sans Devanagari` | 400, 500, 600, 700 |
| Monospace (Message Samples, URLs, `1930`) | `Spline Sans Mono` *(Stitch)* / `JetBrains Mono` *(Brief — see Section 4)* | 500 |

Type tokens:
- `display-lg`: `48px / 56px`, `-0.75px`, `700` (`32px / 40px`, `-0.5px` on mobile)
- `headline-lg`: `36px / 44px`, `-0.5px`, `700` (`26px / 34px`, `-0.25px` on mobile)
- `headline-md`: `24px / 32px`, `-0.2px`, `600`
- `headline-sm`: `20px / 28px`, `0px`, `600`
- `title-lg`: `18px / 26px`, `0px`, `700`
- `title-md`: `16px / 24px`, `0.1px`, `700`
- `body-lg`: `17px / 27px`, `0px`, `400`
- `body-md`: `15px / 24px`, `0.1px`, `400`
- `body-sm`: `13px / 20px`, `0.15px`, `400`
- `label-lg`: `15px / 20px`, `0.1px`, `700`
- `label-md`: `13px / 18px`, `0.25px`, `700`
- `label-sm`: `12px / 16px`, `0.3px`, `700`
- `hindi-md`: `16px / 26px`, `0px`, `400`
- `mono-md`: `14px / 22px`, `0px`, `500`

### Spacing, Radius & Motion

- **Spacing:** `xs: 4px`, `sm: 8px`, `md: 16px`, `lg: 24px`, `xl: 32px`, `2xl: 48px`, `3xl: 64px`
- **Border Radius:** `sm: 8px`, `md (DEFAULT): 12px`, `lg: 16px`, `xl: 24px`, `full: 9999px`
- **Transitions:** `state-change: 120ms ease-out`, `surface-enter: 220ms cubic-bezier(0.2, 0, 0, 1)`, `surface-exit: 150ms cubic-bezier(0.3, 0, 1, 1)`
- **Container Max Width:** `1200px` (standard desktop pages), `880px` (Settings), `460px` (Auth card)

---

## 3. Reusable Component Patterns

1. **Desktop Header (`72px` height)**: Sticky top bar with `border-b`, `max-w-[1200px]` container, BrandLogo (`40x40px` mark + `Satark AI` + `Digital Safety Assistant`), 5-link pill navigation (`Home`, `Analyze`, `Awareness`, `History`, `Settings`), and right action cluster (`EN | हिंदी` button, `40x40px` theme toggle icon button, `Sign in` secondary pill).
2. **Mobile Header (`64px` height) & Bottom Nav (`68px` height)**: Sticky mobile top bar with `36x36px` logo mark + `Satark AI` wordmark, `EN | हिंदी` button (`36px` height), and theme toggle (`36x36px`). Fixed bottom 4-column grid (`Home`, `Analyze`, `Guides`, `Settings`).
3. **Shared Footer**: Top border, `max-w-[1200px]`, left block with `Satark AI` title + independent consumer fraud advisory & `1930` / `cybercrime.gov.in` emergency details; right block with `Awareness Centre`, `Analysis History`, and `Privacy & Settings` links.
4. **Buttons & Badges**: Primary (`#005B57`, `min-h-[48px]` or `52px`), Secondary bordered, Icon button (`40x40px`), Status badges (`error`, `warning`, `success`).
5. **Cards**: Elevated card (`rounded-lg`, `1px` border, `surface-container-lowest`, `p-lg`/`p-xl`), Interactive card (hover border highlight with `120ms` transition).

---

## 4. Discrepancies & Resolutions

1. **Monospace Font Family (`Spline Sans Mono` vs `JetBrains Mono`)**:
   - All Stitch HTML files configure `Spline Sans Mono` and load it via Google Fonts, while the project brief specifies `JetBrains Mono` for suspicious message examples.
   - **Phase 1 approach:** Preserved Stitch's `Spline Sans Mono` token in CSS/typography to avoid unapproved visual changes from the Stitch screenshots, and flagged this in the Phase 1 report for approval before switching to `JetBrains Mono`.
2. **Missing Mobile HTML File for Analysis Workspace**:
   - `design-reference/mobile/mobile.png` displays 4 mobile screens, including "Check a message" (far right), whereas `design-reference/mobile/` only includes 3 HTML files (`code.html`, `code (2).html`, `code (3).html`).
3. **Desktop vs. Mobile Navigation Differences**:
   - Desktop nav has 5 links (`Home`, `Analyze`, `Awareness`, `History`, `Settings`) plus `Sign in`.
   - Mobile bottom nav has 4 links (`Home`, `Analyze`, `Guides`, `Settings`), omitting `History` and labeling Awareness as `Guides`.
   - Both desktop and mobile navigation patterns are faithfully implemented in the responsive shell (`md:flex` for desktop top nav, `md:hidden` for mobile compact header & bottom nav).
4. **Custom Brand Logo Replacement**:
   - Replaced the generic Stitch rounded-square eye-in-shield icon with the custom Satark AI SVG mark (deep teal protective shield, stylized white `S`, small mint `#14B8A6` dot near upper-right of the `S`).
5. **Native `<select>` Right-Padding in Screenshots**:
   - In `analysis-workspace-ss.png` and `settings.png`, browser default select chevrons slightly overlap option text; future form controls should include explicit right padding (`pr-8` / `pr-xl`).
