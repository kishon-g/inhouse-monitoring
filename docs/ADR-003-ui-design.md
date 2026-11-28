# Inhouse Monitoring — ADR-003: UI & Design System

> Canonical UI, visual design, and interaction guide for humans and AI coding agents working on Inhouse Monitoring.
>
> **Rule:** This document is authoritative for UI design decisions. Do not introduce decorative flourishes, marketing copy, extra typography systems, or visual clutter that violate these principles.

---

## 1. Design Benchmark

Inhouse Monitoring's UI standard is the restraint, clarity, and polish of **shadcn/ui's website** and **Vercel's website and dashboard**:

- **Simple purpose** — every screen exists to accomplish one clear job.
- **Simple architecture** — predictable layouts, shallow component trees, and standard `shadcn/ui` + Tailwind CSS primitives.
- **Simple design** — clarity through spacing, alignment, and typographic hierarchy rather than decoration.

---

## 2. Core Principles

### Cut Copy; Fix the Layout
- Eliminate taglines, helper text, subtitles, and secondary labels.
- **Rule:** If a screen needs explanatory copy to make sense, **fix the layout** — do not patch unclear UX with more words.
- Labels should be concise, direct, and functional (e.g., `Email`, `Password`, `Sign in`).

### Elevate UX, DX, and AX Together
Every UI decision must simultaneously improve all three without breaking existing behavior:

- **User Experience (UX):** Instant scannability, zero visual noise, obvious primary actions, fast keyboard and pointer flows, accessible controls.
- **Developer Experience (DX):** Built directly on canonical `shadcn/ui` primitives and Tailwind semantic tokens, minimal bespoke CSS, easy to refactor safely.
- **Agent Experience (AX):** Predictable file structure, consistent component patterns, and unambiguous constraints so AI agents generate cohesive UI without drifting into ornamental bloat.

### Mobile Responsiveness (Mandatory)
- Every screen, layout, form, navigation shell, modal, and data table **must** be fully responsive across mobile, tablet, and desktop viewports.
- Design mobile-first using Tailwind responsive breakpoints (`sm:`, `md:`, `lg:`) with zero unintended horizontal page overflow.
- Keep tap targets comfortable on touch devices, collapse navigation cleanly on narrow viewports, and ensure wide data tables scroll horizontally within their own container or adapt cleanly on mobile.

### Whitespace Over Chrome
- Use layout, alignment, and generous spacing to group related elements.
- Do not wrap every group of elements in a bordered box or separate every block with horizontal rules.
- Reserve borders and surfaces for interactive controls (inputs, buttons, tables, dialogs) and true structural boundaries.

### Restrained Color & Typography
- Use the default neutral sans-serif typography and standard font weights/sizes.
- Stick to the semantic theme tokens (`background`, `foreground`, `muted-foreground`, `primary`, `destructive`) with high contrast and clean surfaces.
- Avoid stacking multiple color shades, tints, and opacity layers across a single view.

---

## 3. Design Slop Indicators (Strictly Avoid)

The following patterns are explicit **design slop indicators** and must not appear in Inhouse Monitoring's UI:

| Indicator | Rule |
|---|---|
| **Taglines** | No marketing taglines, subtitles, welcome blurbs, or decorative footer disclaimers. |
| **Italicized words** | Do not use italics for stylistic emphasis in headings or UI copy. |
| **Instrument Serif** | Do not introduce `Instrument Serif` or decorative serif display fonts. |
| **Negative kerning** | Do not apply tight/negative letter-spacing tricks (`tracking-tighter`, negative `letter-spacing`) for aesthetic effect. |
| **Over-the-top detailed UI** | No ornamental micro-badges, redundant status pills, decorative icons, or hyper-detailed chrome. |
| **Dividers** | Avoid `<Separator />` and horizontal rules (`<hr>`) to break up sections — use spacing and layout instead. |
| **Multiple color shades & opacities** | Avoid layered opacity tints (e.g., `bg-muted/40`, `bg-primary/10`) and multi-shade color palettes. Keep surfaces crisp and consistent. |
| **Containers with borders** | Do not wrap every section in bordered cards/boxes or nest bordered containers inside containers. |
| **Diagrams** | Do not add decorative diagrams or visual schematics to the UI — the more detailed, the worse. |
| **Code breadcrumbs** | Do not use code-style or path-style breadcrumbs (e.g., `app / auth / login`) as decorative headers. |
| **Section numbering** | Do not prefix UI sections with decorative numbers (`01.`, `02.`, `03.`). |

---

## 4. Component & Layout Guidelines

1. **Prefer `shadcn/ui` primitives directly** (`Button`, `Input`, `Form`, `Table`, `Tabs`, `Dialog`) with minimal overrides.
2. **One clear primary action per view** — secondary actions should stay quiet (`ghost` or `link` variants) and never compete visually.
3. **Forms:** Label + control + validation error only. No redundant descriptions or placeholder essays.
4. **Dashboards & Tables:** Lead with real data, clean alignment, and direct controls (search, filter, sort, pagination) rather than decorative KPI cards or explanatory banners.
5. **Responsive by default:** Stack toolbars, filters, and multi-column grids gracefully on small screens (`flex-col sm:flex-row`, `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`), and contain horizontal scrolling inside table wrappers rather than overflowing the viewport.
6. **Consistency over novelty:** Reuse established spacing, header, and layout patterns across all routes rather than inventing a new visual style per page.

---

## 5. AI Agent Rules

AI coding agents building or modifying UI in Inhouse Monitoring MUST:

1. Read this `ADR-003-ui-design.md` before creating or redesigning any UI screen or component.
2. Cut taglines, helper text, and secondary labels by default — if a screen feels unclear without them, redesign the layout instead.
3. Ensure every screen and component is mobile-responsive (mobile-first Tailwind layouts, touch-friendly controls, no horizontal page overflow).
4. Reject every item listed in **Section 3 (Design Slop Indicators)** during both implementation and code review.
5. Keep changes safe and incremental — improve UX, DX, and AX together without breaking existing routes, types, or server contracts.
6. Stick to `shadcn/ui`, Tailwind CSS semantic tokens, and `lucide-react` icons (used functionally, not decoratively).