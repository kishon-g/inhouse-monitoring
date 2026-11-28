# Inhouse Monitoring — ADR-005: Dashboard Shell & Layout Architecture

> Canonical layout, navigation, and workspace specification for the authenticated Inhouse Monitoring application (`/_app/*`).
>
> **Rule:** This document is authoritative for the authenticated dashboard shell structure, top bar controls, sidebar navigation, and default overview content area. All implementations must also satisfy `ADR-001`, `ADR-002`, `ADR-003`, and `ADR-004`.

---

## 1. Three-Section Shell Architecture

Every authenticated route under `src/routes/_app/` renders inside a persistent three-section shell:

1. **Top Bar** — Full-width header across the top of the viewport.
2. **Sidebar** — Left navigation rail (persistent on desktop, collapsible drawer/sheet on mobile).
3. **Content Area** — Main scrollable workspace rendering the active route (`<Outlet />`).

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Top Bar                                                                 │
│ [≡] Inhouse Monitoring v0.1.0        [ Search... ]   [?] [Lang] [Theme] [User] │
├──────────────────┬──────────────────────────────────────────────────────┤
│ Sidebar          │ Content Area                                         │
│                  │                                                      │
│ • Overview       │  (Default: Overview graphs via Recharts)             │
│ • View All       │                                                      │
│   Beneficiary    │                                                      │
│ • (Extensible    │                                                      │
│    modules...)   │                                                      │
│                  │                                                      │
└──────────────────┴──────────────────────────────────────────────────────┘
```

---

## 2. Top Bar Specification

### Left End
- **Mobile navigation trigger** (visible below `md` breakpoint to open the sidebar drawer).
- **Application Name + Version:** `Inhouse Monitoring` with the application version (e.g., `v0.1.0`, sourced from a shared version constant / `package.json` — never hardcoded across multiple components).

### Center
- **Global Search Bar:**
  - Centered search input on desktop (`md+`) for searching across application records (e.g., beneficiaries, modules).
  - Adapts cleanly on narrow mobile viewports (compact icon trigger or expandable search bar) with zero horizontal overflow.

### Right End (Ordered Right-to-Left)
Starting from the **rightmost edge** moving inward, controls appear in this exact order:

| Position (from right) | Control | Details |
|---|---|---|
| 1 (Rightmost) | **User Avatar** | `shadcn/ui` Avatar + `DropdownMenu` displaying user identity (`name`, `email`, role) and **Sign out** action. |
| 2 | **Theme Toggle** | **Magic UI Animated Theme Toggler** (`animated-theme-toggler`) switching cleanly between light and dark themes. |
| 3 | **Language Selection** | Existing `LanguageSwitcher` (`shadcn/ui` `DropdownMenu`) for `English`, `தமிழ்`, and `සිංහල` (per `ADR-004`). |
| 4 (Innermost of right cluster) | **Help** | Clean help trigger (icon button / menu) for documentation, shortcuts, or support links. |

Visual order left-to-right in the right cluster:
`[Help]` → `[Language Selection]` → `[Theme Toggle]` → `[User Avatar]`

---

## 3. Sidebar Specification

- **Navigation Registry:** Define sidebar items in a typed configuration module (e.g., `src/features/dashboard/navigation.ts`) with route path, i18n label key, functional `lucide-react` icon, and optional `allowedRoles` (`"SUPER_ADMIN" | "ADMIN"`).
- **Default Active Item:** **Overview** (`/dashboard`) — automatically highlighted when the user lands in the app after login and 2FA verification.
- **Initial Navigation Items:**
  1. **Overview** (`/dashboard`) — Post-login landing view displaying summary graphs.
  2. **View All Beneficiary** (`/beneficiaries`) — Server-driven beneficiary management table.
  3. **Extensible slots** — Additional domain modules and `SUPER_ADMIN`-only administrative views plug into the navigation registry without modifying the shell layout.
- **Active State:** Highlight the active route clearly using standard semantic tokens (`bg-muted text-foreground font-medium`) without decorative pills or heavy borders (per `ADR-003`).
- **Mobile Behavior (Mandatory per `ADR-003`):** Below `md`, the sidebar collapses into a slide-over `shadcn/ui` `Sheet` triggered from the top bar and closes automatically upon route navigation.

---

## 4. Content Area & Default Overview

- **Default Post-Login Route (`/dashboard` — Overview):**
  - Displays a focused set of analytical graphs representing key Inhouse Monitoring metrics.
  - Built with **Recharts** (per `ADR-001` Section 13).
  - Each graph widget fetches its own data via an independent **TanStack Query** query (avoiding monolithic dashboard payloads).
  - Responsive grid layout (`grid-cols-1 lg:grid-cols-2`) adapting cleanly to mobile, tablet, and desktop.
- **Design Restraint (per `ADR-003`):**
  - No marketing taglines, welcome blurbs, decorative KPI chrome, or nested bordered boxes.
  - Lead with clear chart titles and real data.

---

## 5. Internationalization & Theme Integration

- **i18n (`ADR-004`):** Every sidebar item label, top bar control (`Search`, `Help`, `Sign out`, theme/language `aria-label`s), and overview chart heading must live in `src/i18n/locales/{en,ta,si}/dashboard.json` and `common.json` with 100% key parity.
- **Theme:** Light/dark theme state toggled by Magic UI's `AnimatedThemeToggler` must persist across reloads and keep Recharts colors and `shadcn/ui` tokens readable in both themes.

---

## 6. AI Agent Rules

AI coding agents building or modifying the Inhouse Monitoring dashboard MUST:

1. Preserve the **3-section shell** (Top Bar, Sidebar, Content Area) across all `/_app/*` routes.
2. Keep the exact **Top Bar** placement: `Inhouse Monitoring + version` (left), `Search` (center), and `[Help] [Language] [Theme Toggle] [User Avatar]` (right).
3. Use **Magic UI Animated Theme Toggler** for the theme switch, **Recharts** for overview graphs, and **`shadcn/ui`** for Avatar, DropdownMenu, Sheet (mobile sidebar), and Search input.
4. Register new sidebar pages in the typed navigation config (with i18n keys across `en`, `ta`, and `si` and server-side role guards where required).
5. Verify mobile responsiveness (`360px+` through desktop) and `ADR-003` visual restraint on every dashboard change.