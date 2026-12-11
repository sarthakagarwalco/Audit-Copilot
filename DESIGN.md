---
name: AuditCopilot
description: Swiss Archival Audit Ledger — light-first institutional visual system for continuous financial screening and forensic exception review.
colors:
  prussian-navy: "#132238"
  prussian-navy-hover: "#1D314F"
  royal-cobalt: "#1E40AF"
  royal-cobalt-hover: "#1E3A8A"
  cobalt-wash: "#EFF6FF"
  archival-stone: "#F4F5F7"
  ledger-white: "#FFFFFF"
  cool-mist: "#ECEFF3"
  surface-subtle: "#F8FAFC"
  hairline-border: "#DCE1E8"
  control-border: "#CBD3DF"
  charcoal-ink: "#111827"
  slate-ink: "#475569"
  muted-slate: "#525E70"
  crimson-alert: "#B91C1C"
  crimson-wash: "#FEF2F2"
  ochre-warning: "#B45309"
  ochre-wash: "#FFFBEB"
  forest-clearance: "#047857"
  forest-wash: "#ECFDF5"
typography:
  display:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.03em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "4px"
  md: "6px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "20px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.royal-cobalt}"
    textColor: "{colors.ledger-white}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.royal-cobalt-hover}"
  button-secondary:
    backgroundColor: "{colors.ledger-white}"
    textColor: "{colors.charcoal-ink}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  button-danger:
    backgroundColor: "{colors.crimson-alert}"
    textColor: "{colors.ledger-white}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  sheet-panel:
    backgroundColor: "{colors.ledger-white}"
    rounded: "{rounded.md}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.ledger-white}"
    textColor: "{colors.charcoal-ink}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
---

# Design System: AuditCopilot

## Overview

**Creative North Star: "The Swiss Archival Audit Ledger"**

AuditCopilot rejects generic dark-mode dashboard clichés in favor of a light-first institutional workbench modeled on European regulatory bulletins and modern corporate treasury clearing desks. Working surfaces remain calm, bright, and flat so dense financial figures, multi-thousand-row ledgers, and multi-paragraph corporate policy clauses stay effortless to scan across prolonged audit sessions.

Authority comes from proportion, crisp typographic contrast between headline exposure totals and tight metadata headers, and visible structural seams rather than decorative gradients, drop shadows, or glowing containers. Semantic color is rationed exclusively to operational meaning: escalation, statistical warning, clearance, and active selection.

**Key Characteristics:**
- Light-first cool archival stone canvas (`#F4F5F7`) supporting pure white flat working sheets (`#FFFFFF`).
- Anchored deep Prussian navy top command bar (`#132238`) carrying primary workspace navigation and runtime provenance.
- Single `1px` architectural hairline borders (`#DCE1E8`) dividing telemetry columns, charts, and evidence panels without nested card stacks.
- Strict functional separation between `Public Sans` UI prose and `JetBrains Mono` identifiers, timestamps, and JSON payloads.

## Colors

The palette pairs restrained institutional neutrals and a deep Prussian navy shell with one royal cobalt interactive accent and disciplined semantic status inks.

### Primary
- **Prussian Navy** (`#132238`): Anchors the persistent top workspace header bar (`56px`–`64px` height), grounding navigation and signaling enterprise compliance authority.
- **Royal Cobalt** (`#1E40AF`): Primary interactive action fill, keyboard focus outline, active filter highlight, and empirical Benford bar series. Shifts to deep cobalt (`#1E3A8A`) on hover.

### Secondary
- **Crimson Alert** (`#B91C1C` on `#FEF2F2` wash): Reserved strictly for `ESCALATED` case status, `CRITICAL` severity/risk ratings, Threshold Splitting rule signals, and destructive reset confirmations.
- **Ochre Warning** (`#B45309` on `#FFFBEB` wash): Reserved for Benford theoretical curve contrast, `Watch` MAD thresholds, Duplicate Invoice badges, and `Pending` ERP approval indicators.
- **Forest Clearance** (`#047857` on `#ECFDF5` wash): Reserved for `APPROVED_FALSE_POSITIVE` clearance badges, remediation confirmation panels, and conformant Benford MAD indicators.

### Neutral
- **Archival Stone** (`#F4F5F7`): Primary workspace page background providing gentle separation behind white sheets.
- **Ledger White** (`#FFFFFF`): Primary sheet surface for telemetry, charts, exception queue rows, and forensic dossier panels.
- **Cool Mist** (`#ECEFF3`) & **Subtle Surface** (`#F8FAFC`): Secondary surface fills for table column headers, segmented tab tracks, loading skeletons, and structured evidence blocks.
- **Charcoal Ink** (`#111827`), **Slate Ink** (`#475569`), and **Muted Slate** (`#525E70`): High-contrast text hierarchy maintaining WCAG AA (`>= 4.5:1`) readability on all light surfaces.

### Named Rules
**The Rationed Signal Rule.** Saturated red, amber, green, and cobalt never decorate inactive surfaces; color appears only to encode action, selection, data series, or verified audit risk.

**The Hairline Seam Rule.** Adjacent panels and telemetry columns divide with `1px` structural borders (`#DCE1E8`) rather than floating elevation or colored left-edge accent bars.

## Typography

**Display Font:** `Public Sans` (fallback `system-ui, -apple-system, sans-serif`)
**Body Font:** `Public Sans` (fallback `system-ui, -apple-system, sans-serif`)
**Label/Mono Font:** `JetBrains Mono` (fallback `ui-monospace, SFMono-Regular, monospace`)

**Character:** Civic neo-grotesque clarity with neutral apertures and disciplined tabular numerals (`font-variant-numeric: tabular-nums`), paired with crisp monospace reserved purely for ledger IDs, invoice strings, ISO timestamps, and raw JSON tool payloads.

### Hierarchy
- **Display** (700, `1.875rem` / `30px`, line-height `1`, tracking `-0.025em`): Primary `Flagged Exposure` dollar figure leading the executive telemetry band.
- **Headline** (600, `0.9375rem` / `15px`, line-height `1.35`, tracking `-0.015em`): Workspace title, chart panel headings, and queue section headers.
- **Title** (600, `0.875rem` / `14px`, line-height `1.4`): Drawer section headers, modal headers, and confirmation prompts.
- **Body** (400–500, `0.75rem` / `12px`–`0.8125rem` / `13px`, line-height `1.5`): Table cells, evidence summaries, and policy prose capped around `70ch`.
- **Label** (600, `0.75rem` / `12px`, tracking `0.03em`, uppercase): Table column headers, telemetry slot labels, and uppercase section dividers.

### Named Rules
**The Functional Monospace Rule.** Monospace applies strictly to verifiable machine identifiers (`TX-*`, `INV-*`, `VND-*`, `EMP-*`), currency cells inside data tables, timestamps, and raw tool JSON—never as cosmetic styling on headings or prose.

## Layout

Content lives inside a centered `1400px` maximum-width workspace (`px-4 sm:px-6 py-6`) structured into three vertical bands with `20px` (`space-y-5`) rhythm:
1. **Executive Telemetry Band:** Unified 4-column hairline-divided strip (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-12`) weighting `Flagged Exposure` (`4 cols`) ahead of clickable `Open Queue` (`3 cols`), `Escalated` (`2 cols`), and `Ledger Screened` (`3 cols`).
2. **Analytical Telemetry Split:** 12-column grid pairing Deterministic Rule breakdown (`5 cols`) with Benford's Law First-Digit Distribution (`7 cols`), keeping chart baselines and bottom summary strips visually level.
3. **Flagged Exceptions Queue:** Full-width dense working table with top status segmented tabs, rule/department selectors, live search, CSV/Markdown export actions, and `15/25/50`-row pagination.

On viewports under `1024px`, telemetry divides cleanly into 2-column or stacked rows and the analytical split collapses vertically without horizontal page overflow (`390px` verified).

## Elevation & Depth

Surfaces sit flat on the archival stone canvas using `1px` borders (`#DCE1E8`) and subtle tonal contrast (`#FFFFFF` vs `#F8FAFC` vs `#ECEFF3`). Ambient drop shadows (`0 20px 40px -12px rgba(15, 23, 42, 0.18)`) are reserved exclusively for overlaid focus surfaces—the slide-over Forensic Dossier drawer, Policy Corpus modal, CSV Import dialog, and Confirmation dialogs—resting above a `#0F172A/45` scrim.

### Named Rules
**The Flat-By-Default Rule.** Resting dashboard panels and table rows carry zero box-shadow; elevation marks only modal interruption or active inspection overlays.

## Shapes

Sharp architectural precision: `6px` (`rounded-md`) on major panel containers, drawers, and modals; `4px` (`rounded`) on buttons, inputs, select dropdowns, and status/rule badges; `9999px` (`rounded-full`) solely for progress indicator bars and tiny legend dots.

## Components

### Buttons
- **Shape:** Subtle crisp rectangle (`4px` radius, `min-height: 34px`).
- **Primary:** Solid Royal Cobalt (`#1E40AF`) with white `600`-weight label and `8px 16px` padding (inverted crisp white on `#132238` dark header).
- **Hover / Focus:** Shifts smoothly to `#1E3A8A` (`150ms` ease) with `2px solid #1E40AF` (`2px` offset) keyboard focus ring.
- **Secondary / Danger:** Hairline-bordered white (`#FFFFFF` / `#CBD3DF`) for routine utilities; solid Crimson (`#B91C1C`) exclusively for escalation and destructive reset confirmation.

### Chips & Status Badges
- **Style:** Compact bordered rectangular pills (`4px` radius, `1px` semantic border, light tinted wash, high-contrast semantic ink).
- **State:** Always pair color with explicit text labels and/or `lucide-react` icons (`AlertCircle`, `ShieldAlert`, `CheckCircle2`) so color never acts alone.

### Containers & Panels
- **Corner Style:** `6px` radius (`rounded-md`).
- **Background:** `#FFFFFF` on `#F4F5F7` canvas, `#F8FAFC` for nested structured evidence blocks.
- **Border:** `1px solid #DCE1E8` throughout.
- **Internal Padding:** `20px` (`p-5`) on main telemetry and chart panels; `16px` (`p-4`) inside drawer evidence cards.

### Inputs / Fields
- **Style:** `#FFFFFF` fill with `1px solid #CBD3DF`, `4px` radius, `16px` font floor on mobile (`sm:text-xs`) to prevent mobile zoom.
- **Focus:** Border transitions to `#1E40AF` paired with `#1E40AF` caret and visible `:focus-visible` ring.

### Forensic Dossier Drawer (Signature Component)
Slide-over right-hand panel (`max-w-2xl`) displaying Deterministic Rule Evidence, the **3-Node Evidence Verification Chain** (`Vendor History` -> `ERP Approval Log` -> `Policy Corpus`), a clickable Policy Clause citation jumping straight into the filtered Policy Viewer, structured human-readable tool execution cards with optional `Raw JSON` toggles, `Prev/Next` queue stepping, and a sticky Auditor Sign-Off dock.

## Do's and Don'ts

### Do:
- **Do** use `1px` structural hairline dividers (`#DCE1E8`) to separate telemetry metrics inside a unified band instead of repeating four identical icon-square cards.
- **Do** render numeric financial columns, percentages, and counts with `tabular-nums` so vertical columns align cleanly.
- **Do** spatially isolate destructive reset actions (`Reset Seed`) behind explicit confirmation modals.
- **Do** keep `Escape` modal dismissal scoped to the topmost overlay (`PolicyModal` over `AgentTraceDrawer`).

### Don't:
- **Don't** place uppercase kickers or eyebrows above section headings.
- **Don't** add thick (`> 1px`) colored left or right border stripes onto cards, table rows, or callouts.
- **Don't** hardcode sample transaction counts (`3,000 TX`) or status filters; bind every badge and export scope directly to live backend state.
- **Don't** expose raw JSON dumps as the primary UI inside agent investigations when structured domain cards communicate vendor, approval, and policy facts clearly.
