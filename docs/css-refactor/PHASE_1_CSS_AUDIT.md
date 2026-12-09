# PHASE 1: CSS ARCHITECTURE AUDIT AND BASELINE
**Project:** DYPIU NBA Attainment / Outcome-Based Education (OBE) System  
**Auditor:** Senior Frontend Architect  
**Date:** October 25, 2026  
**Status:** Complete  

---

## Section 1 — Executive Summary

### 1.1 Overview of Current CSS Architecture
The DYPIU NBA Attainment frontend is an enterprise academic intelligence platform built with React 19 and Vite 8.2 (utilizing Rolldown bundler bindings). The styling architecture currently operates in a **hybrid state**:
1. **Global Semantic Custom Properties (`src/index.css`)**: 
   A centralized CSS variable dictionary is declared on `:root` (Light mode) and `[data-theme="dark"]` (Dark mode), providing consistent design tokens for glass surfaces (`--surface-card`, `--surface-header`, `--surface-input`), borders (`--border-glass`), typography colors (`--text-primary`, `--text-secondary`, `--text-muted`), shadows (`--shadow-card`), and blur filters (`--glass-blur`).
2. **Heavy Inline Style Reliance (`style={{ ... }}`)**:
   Despite the presence of CSS variables and utility classes, the project contains **8,536 inline style declarations** across 253 JSX files. Approximately 80.6% of these inline styles are located inside `src/features/`.
3. **Reactive Dark-Mode Attribute Hack**:
   Because thousands of JSX elements originally hardcoded light background colors (`#ffffff`, `#f8fafc`) and dark text colors (`#0f172a`, `#64748b`), `src/index.css` implements an aggressive override layer using CSS attribute substring selectors (e.g., `[data-theme="dark"] [style*="background: #ffffff"] !important`).
4. **Isolated Chatbot Stylesheets**:
   The Emmu AI Assistant widget and chat modal are styled via two dedicated external stylesheets (`EmmuWidget.css`, `EmmuChatModal.css`) totaling 1,736 lines, cleanly prefixed under `.emmu-*`.
5. **Dead Boilerplate**:
   `src/App.css` (184 lines) is leftover boilerplate from the default Vite template and is never imported.

### 1.2 Main Maintainability Problems
- **DOM & Memory Overhead**: Creating and reconciling 8,500+ inline JavaScript style objects on every render cycle places unnecessary pressure on the React reconciler.
- **Specificity Escalation**: The use of `!important` on attribute selectors (`[style*="..."] !important`) breaks natural CSS cascade and prevents deliberate, localized style overrides.
- **Pseudo-state Limitations**: Hover, focus-visible, and active states cannot be written inline, leading to repetitive `onMouseEnter`/`onMouseLeave` imperative DOM mutations in JSX.
- **Fragmented Responsive Logic**: While `src/index.css` defines mobile breakpoints (1024px, 760px, 420px), many feature screens attempt to handle responsive widths through hardcoded inline flex-wrap or fixed pixel widths.

### 1.3 Scope of Refactoring
- **Phase 1 (Current)**: Zero-code-change inspection, measurements, test/build baseline establishment, and dependency mapping.
- **Phase 2 (Subsequent)**: Systematic extraction of static inline styles to utility classes and shared UI primitives, elimination of `!important` attribute hacks, and consolidation of repeated layout patterns.

### 1.4 Main Risks to Preserving the Existing UI
- Modifying CSS custom property cascade orders could inadvertently alter card translucent glass backgrounds or border contrast.
- Removing inline styles prematurely without matching the exact specificity of `[data-theme="dark"]` overrides could break dark mode readability.
- Table headers and data cells in dense academic matrices (CO-PO, ATR, End-Sem Marks) have delicate padding and vertical alignments that must remain pixel-stable.

---

## Section 2 — Repository Baseline

### 2.1 Repository Setup & Environment
- **Framework:** React 19.2.8 + React DOM 19.2.8
- **Bundler:** Vite 8.2.0 (Rolldown engine)
- **Routing:** React Router DOM 7.18.2
- **Linter:** Oxlint 1.75.0
- **CSS Preprocessors / Frameworks:** None (Vanilla CSS + native CSS custom properties; no Tailwind, Sass, or CSS Modules installed).
- **Package Manager:** npm (Lockfile version: `package-lock.json` v3).

### 2.2 Git Working-Tree Status
Prior to this audit, the working tree contained pre-existing user changes on 12 files representing Phase 1 UI component architecture improvements and 1 new test file:
```text
Changes not staged for commit:
  modified:   src/components/ui/Badge.jsx
  modified:   src/components/ui/Button.jsx
  modified:   src/components/ui/EmptyState.jsx
  modified:   src/components/ui/GlassCard.jsx
  modified:   src/components/ui/Modal.jsx
  modified:   src/components/ui/StatCard.jsx
  modified:   src/features/director/DirectorDashboard.jsx
  modified:   src/features/hod/HodDashboard.jsx
  modified:   src/features/programme-coordinator/CourseExcelImportModal.jsx
  modified:   src/features/programme-coordinator/ProgrammeCoordinatorDashboard.jsx
  modified:   src/features/reports/ReportsHub.jsx
  modified:   src/features/review/CoordinatorReviewHub.jsx

Untracked files:
  test/SharedUIComponents.test.mjs
```
*All pre-existing changes have been preserved strictly without modification or stashing.*

### 2.3 Automated Test Baseline
- **Command:** `node --test test/*.test.mjs`
- **Exit Status:** 0 (Success)
- **Duration:** 101.28 ms
- **Summary:**
  - Total Tests: **84 passed** (0 failed, 0 skipped, 0 cancelled)
  - Total Test Suites: **21 passed**
  - Coverage: CO Indirect Attainment, Programme PO/PSO Drilldowns, Quick Analysis mathematical invariants, Role Analytics Scoping & RBAC route configurations, and Shared UI Component interfaces.

### 2.4 Production Build Baseline
- **Command:** `npm run build` (`vite build`)
- **Exit Status:** 0 (Success)
- **Duration:** 941 ms
- **Summary:**
  - 2,893 modules transformed cleanly.
  - Zero chunk warnings (all chunks strictly < 650 kB).
  - Main application bundle: `dist/assets/index-BXSzX53d.js` (161.12 kB / gzip: 33.52 kB).
  - Main application stylesheet: `dist/assets/index-CEpsufQo.css` (36.92 kB / gzip: 7.29 kB).
  - Emmu assistant stylesheet: `dist/assets/IqacEmmuAssistant-DM3gDUf7.css` (23.22 kB / gzip: 5.28 kB).

---

## Section 3 — Stylesheet Inventory

The repository contains exactly **4 external `.css` files** (3,546 total lines):

| File | Purpose | Approx. Lines | Scope | Importing Files | Risks / Observations |
| :--- | :--- | :---: | :--- | :--- | :--- |
| [`src/index.css`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/index.css) | Core global stylesheet: semantic tokens, glass utility classes, resets, layout primitives, and dark-theme inline overrides. | 1,626 | Global (`:root`, `[data-theme]`, body, tables, forms, `.glass-*`) | [`src/main.jsx`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/main.jsx) | Highest risk. Contains `[style*="..."] !important` overrides that interact unpredictably with inline refactoring. |
| [`src/App.css`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/App.css) | Default Vite demo boilerplate (Vite logo animations, counter button, docs links). | 184 | Scoped IDs (`#center`, `#next-steps`, `.counter`) | **None (Dead Code)** | Zero risk to remove or replace in future phases; not imported anywhere in the project. |
| [`src/components/emmu/EmmuChatModal.css`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/components/emmu/EmmuChatModal.css) | Chat modal layout, message bubbles, markdown styling, typing indicators, and pop-down animations. | 1,098 | Component Scoped (`.emmu-*`) | `EmmuChatModal.jsx`, `OffscreenChatPanel.jsx` | Low risk. Well-isolated prefixing; uses its own theme tokens. |
| [`src/components/emmu/EmmuWidget.css`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/components/emmu/EmmuWidget.css) | Floating action button, pulsing rings, eye blink animations, tooltip flyouts, suggestion chips. | 638 | Component Scoped (`.emmu-*`) | `EmmuWidget.jsx` | Low risk. Uses specific z-indexes and 3D transforms. |

---

## Section 4 — Inline Style Inventory

A comprehensive scan of `src/` identified **8,536 occurrences of `style={{ ... }}`** across **253 JSX files**.

### 4.1 Quantitative Distribution by Subdirectory
| Subdirectory | Inline Style Count | Percentage of Total | Primary Nature of Styles |
| :--- | :---: | :---: | :--- |
| `src/features/` | 6,885 | 80.6% | Workflows, matrix tables, dashboards, modals, Excel import preview grids. |
| `src/pages/` | 1,064 | 12.5% | Route wrapper shells, page headers, action toolbars. |
| `src/components/` | 587 | 6.9% | Layout chrome, profile sidebars, table cells, shared widgets. |
| `src/context/` | 0 | 0.0% | Pure React state management / providers. |
| **Total** | **8,536** | **100.0%** | |

### 4.2 Classification of Inline Styles
| Classification | Estimated Occurrences | Example Properties | Externalization Feasibility | Associated Risks |
| :--- | :---: | :--- | :---: | :--- |
| **1. Static Presentation** | ~6,150 (~72%) | `display: 'flex'`, `gap: '12px'`, `borderRadius: '12px'`, `padding: '16px'`, `fontSize: '13px'`, `background: 'var(--surface-card)'` | **High** | Requires preserving exact visual box model (padding/margin/gap). |
| **2. Dynamic State/Props** | ~1,540 (~18%) | `color: isErr ? '#ef4444' : ...`, `background: active ? accent : ...`, `opacity: disabled ? 0.5 : 1` | **Medium** | Must be mapped to semantic modifier classes (e.g. `.is-active`, `.has-error`, `.is-disabled`). |
| **3. Runtime Calculated** | ~510 (~6%) | `width: `${progressPct}%``, `transform: `translate(${x}px, ${y}px)``, `gridTemplateColumns: `repeat(${cols}, 1fr)`` | **Low (Keep Inline)** | Genuine runtime calculations should remain inline via style or CSS variable binding. |
| **4. Third-Party Integrations** | ~215 (~2.5%) | Recharts Tooltip wrappers, Three.js container sizes, Lucide icon sizing, html-to-image clone styles | **Low (Keep Inline)** | Modifying library-expected styling can break chart positioning and canvas rendering. |
| **5. Object Merges / Complex** | ~121 (~1.5%) | `style={{ ...surface, ...inputStyle, ...customStyle }}` | **Medium** | Need careful decomposition to ensure composite styles don't conflict. |

### 4.3 Top 10 Heaviest Inline Style Consumers
1. `src/features/analytics/quick-analysis/QuickAnalysisDashboard.jsx` (360 occurrences)
2. `src/features/reports/ReportsHub.jsx` (254 occurrences)
3. `src/features/programme-coordinator/ProgrammeCoordinatorSetupWorkflow.jsx` (242 occurrences)
4. `src/features/hod/HodBatchManagement.jsx` (225 occurrences)
5. `src/features/hod/HodSetupWorkflow.jsx` (224 occurrences)
6. `src/features/analytics/components/ProgrammeDiagnosticSection.jsx` (215 occurrences)
7. `src/pages/iqac/IqacRecoveryPage.jsx` (176 occurrences)
8. `src/components/profile/AccountPanelSection.jsx` (152 occurrences)
9. `src/pages/admin/AdminDashboardPage.jsx` (150 occurrences)
10. `src/features/outcomes/OutcomesManagement.jsx` (149 occurrences)

---

## Section 5 — Embedded Style Inventory

The audit revealed **11 occurrences of embedded `<style>` tags** inside React components:

| File | Component | Line | Content & Static/Dynamic | Externalization Feasibility | Cascade & Maintenance Risks |
| :--- | :--- | :---: | :--- | :---: | :--- |
| [`src/pages/LoginPage.jsx`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/pages/LoginPage.jsx) | `LoginPage` | 787 | Static `@keyframes spin` definition for login loading spinner. | **High** | Injects duplicate keyframe into document head whenever login mounts. Move to `index.css`. |
| `src/features/analytics/co-analytics/CoAnalyticsView.jsx` | `CoAnalyticsSkeleton` | 22 | Static `@keyframes skeleton-loading` animation. | **High** | Duplicated across multiple analytics views; should be consolidated into global `.skeleton-shimmer`. |
| `src/features/analytics/co-direct/CoDirectAttainmentView.jsx` | `CoDirectSkeleton` | 22 | Static `@keyframes skeleton-loading` animation. | **High** | Identical duplicate of skeleton animation. |
| `src/features/analytics/co-indirect/CoIndirectAttainmentView.jsx` | `CoIndirectSkeleton` | 23 | Static `@keyframes skeleton-loading` animation. | **High** | Identical duplicate of skeleton animation. |
| `src/features/analytics/course-analytics/CourseAnalyticsView.jsx` | `CourseAnalyticsSkeleton` | 21 | Static `@keyframes skeleton-loading` animation. | **High** | Identical duplicate of skeleton animation. |
| `src/features/analytics/components/AnalyticsSkeleton.jsx` | `AnalyticsSkeleton` | 13 | Static `@keyframes skeleton-loading` animation. | **High** | Identical duplicate of skeleton animation. |
| `src/features/analytics/quick-analysis/QuickAnalysisDashboard.jsx` | `QuickAnalysisDashboard` | 731 | Static `@keyframes printHeaderFade` and `@media print` rules. | **Medium** | Print styles should reside in a dedicated print stylesheet or print media query block. |
| `src/features/analytics/batch-overview/BatchAnalyticsOverview.jsx` | `BatchAnalyticsSkeleton` | 28 | Static `@keyframes skeleton-loading` animation. | **High** | Identical duplicate of skeleton animation. |
| `src/features/analytics/direct-drilldown/OutcomeDirectDrilldownView.jsx` | `DirectDrilldownSkeleton` | 21 | Static `@keyframes skeleton-loading` animation. | **High** | Identical duplicate of skeleton animation. |
| `src/features/analytics/indirect-drilldown/IndirectEvidenceRecordModal.jsx` | `EvidenceRecordModal` | 844 | Static modal table scrollbar styling. | **High** | Custom scrollbar pseudo-elements should be standardized in `index.css`. |
| `src/features/analytics/indirect-drilldown/OutcomeIndirectDrilldownView.jsx` | `IndirectDrilldownSkeleton` | 25 | Static `@keyframes skeleton-loading` animation. | **High** | Identical duplicate of skeleton animation. |

---

## Section 6 — CSS Dependency Map

```mermaid
graph TD
    HTML[index.html] --> Main[src/main.jsx]
    Main --> IndexCSS[src/index.css]
    
    subgraph Global_Styles [Global Style Engine: src/index.css]
        Tokens[":root & [data-theme] Variables\n(surfaces, borders, typography, shadows)"]
        Resets["Universal & Element Resets\n(body, table, input, select, textarea)"]
        GlassUtils[".glass-surface, .glass-card, .glass-btn,\n.glass-modal, .glass-badge, .stat-card-glass"]
        ThemePatch["[data-theme='dark'] [style*='...']\n(Automated inline style overrides)"]
    end
    
    IndexCSS --> Tokens
    IndexCSS --> Resets
    IndexCSS --> GlassUtils
    IndexCSS --> ThemePatch
    
    subgraph Chatbot_Styles [Isolated Chatbot Modules]
        ChatModalCSS[EmmuChatModal.css] --> ChatModal[EmmuChatModal.jsx & OffscreenChatPanel.jsx]
        WidgetCSS[EmmuWidget.css] --> Widget[EmmuWidget.jsx]
    end
    
    subgraph UI_Primitives [Shared UI Primitives: src/components/ui/]
        GlassCard[GlassCard.jsx]
        StatCard[StatCard.jsx]
        Button[Button.jsx]
        Badge[Badge.jsx]
        Modal[Modal.jsx]
        EmptyState[EmptyState.jsx]
    end
    
    GlassUtils --> UI_Primitives
    
    subgraph Feature_Screens [62 Application Screens & 253 Components]
        Workflows["Workflows (Director, HOD, PC)"]
        Analytics["Analytics & Drilldown Views"]
        Reports["Reports Hub & ATR Engines"]
        Modals["Overlays & Dialogs (50+ fixed)"]
    end
    
    UI_Primitives -.-> Workflows
    ThemePatch ==> Feature_Screens
```

### Import Order and Cascade Dependencies:
1. `index.html` loads base viewport and favicon.
2. `main.jsx` imports `src/index.css` at initialization before mounting `<App />`.
3. `index.css` sets CSS custom properties on `:root` and `[data-theme="dark"]`.
4. Feature screens mount and evaluate inline style objects referencing `var(--surface-card)`, `var(--text-primary)`, etc.
5. In Dark Mode, `index.css`'s high-specificity attribute selectors (`[data-theme="dark"] [style*="background: #ffffff"] !important`) evaluate last in the cascade, forcefully suppressing any lingering light-mode styles.

---

## Section 7 — Duplication Candidates

The audit identified significant presentation duplication across files:

| Candidate | Files / Selectors | Duplication Type | Consolidation Risk | Recommended Verification |
| :--- | :--- | :--- | :---: | :--- |
| **1. Card Surface Container** | 29 files defining `const surface = { background: 'var(--surface-card)', ... }` | Exact duplicate presentation object | Low | Visual comparison of border radii and padding across dashboard cards. |
| **2. Skeleton Loading Animation** | 8 analytics views declaring identical `@keyframes skeleton-loading` in `<style>` blocks | Exact duplicate keyframe block | Very Low | Check loading state in `CoAnalyticsPage` and `BatchAnalyticsPage`. |
| **3. Fixed Modal Overlays** | 50 files declaring `position: 'fixed'`, `inset: 0`, `background: 'rgba(15, 23, 42, 0.65)'`, `backdropFilter: 'blur(4px)'` | Structural duplicate overlay pattern | Medium | Verify backdrop dismiss, z-index layering, and body scroll lock. |
| **4. Form Input Controls** | 23 files declaring `const inputStyle = { height: 40, border: '1px solid var(--border-glass)', ... }` | Near-exact duplicate form style object | Low | Check text input, select dropdown, and number inputs for alignment. |
| **5. Status Indicator Badges** | 34 files declaring ad-hoc `<span>` tags with status colors for 'Met', 'Pending', 'Unmet' | Semantic duplicate chip pattern | Low | Verify color contrast in light/dark mode for status tags. |
| **6. Academic Matrix Tables** | Tables in `COMappingMatrix`, `ReportsHub`, `EndSemMarksHub` repeating inline `th`/`td` styles | Repeated tabular styling | Medium-High | Verify cell borders, sticky headers, and column alignments on complex tables. |

---

## Section 8 — Design Preservation Risks

The following areas are highly sensitive and require strict preservation during externalization:

1. **Dark Theme Attribute Selectors (`!important`)**:  
   If an inline style `style={{ background: '#ffffff' }}` is replaced with a class `.glass-card` before verifying its dark-mode rules, it will lose the `!important` override from `index.css` and could render illegibly if not mapped to a semantic token.
2. **Glassmorphism Backdrop Filters**:  
   `backdrop-filter: var(--glass-blur)` and `-webkit-backdrop-filter: var(--glass-webkit-blur)` require translucent backgrounds (`rgba(255, 255, 255, 0.78)` in light, `rgba(15, 23, 42, 0.72)` in dark). Solid backgrounds break the glass illusion, while fully transparent backgrounds make text unreadable over charts.
3. **Data Table Text & Border Contrast**:  
   Academic attainment matrices require high data density. Cell borders must remain subtle (`var(--border-subtle)`), while numbers and attainment scores (0–3 scale, 0–100%) must remain pure high-contrast (`var(--text-primary)`).
4. **Z-Index Hierarchy**:  
   - Base UI: `z: 1–10`
   - Floating Sidebar / Header: `z: 40–50`
   - Sticky Table Headers: `z: 20`
   - Modal Backdrops: `z: 250`
   - Emmu Floating Assistant: `z: 9999`
   - Confirmation Dialogs: `z: 99999`

---

## Section 9 — Visual Baseline

### 9.1 Visual Tooling Assessment
- **Status:** Headless execution environment.
- **Automated Screenshot Tools:** None installed in `package.json` (no Playwright, Cypress, Puppeteer, or Storybook).
- **Limitation:** In accordance with Phase 1 instructions, no dependencies were installed. Visual equivalence cannot be confirmed through automated screenshot diffs.

### 9.2 Recommended Manual Baseline Checklist
For subsequent visual verification of Phase 2 refactoring, inspect the following representative routes in both Light and Dark themes:

1. **Dashboard Shell & Layout:**
   - Sidebar collapse/expand, floating glass appearance, profile drawer.
   - Routes: `/director/dashboard`, `/hod/dashboard`, `/programme-coordinator/dashboard`.
2. **Analytics & Infographic Charts:**
   - Grouped bars, vertical layout invariant, target benchmark guide lines.
   - Routes: `/admin/analytics/quick-analysis`, `/analytics/batch`, `/analytics/course`.
3. **Complex Academic Tables:**
   - Multi-tier headers, color-coded PSO/PO columns, student PRN masking.
   - Routes: `/reports`, `/mapping`, `/co-attainment`.
4. **Dialogs & Workflow Modals:**
   - Backdrop blur, scroll locking, Excel import preview tables.
   - Screens: Course Excel Import, Send Back for Revision Modal.

---

## Section 10 — Recommended Refactoring Order (Phase 2 & Beyond)

To minimize risk and prevent visual regressions, refactoring should proceed in a strictly dependency-aware sequence:

```mermaid
flowchart TD
    S1["Step 1: Dead Code Cleanup\n(Deprecate unused App.css)"] --> S2["Step 2: Embedded Keyframe Consolidation\n(Extract skeleton-loading & spin to index.css)"]
    S2 --> S3["Step 3: Standardize Form & Input Classes\n(Extract .glass-input, .glass-select into index.css)"]
    S3 --> S4["Step 4: Expand UI Primitive Adoption\n(Replace remaining const surface with GlassCard & StatCard)"]
    S4 --> S5["Step 5: Consolidate Modal & Dialog Overlays\n(Replace manual position:fixed with Modal primitive)"]
    S5 --> S6["Step 6: Table Class Standardization\n(Replace inline table th/td styles with .audit-data-table)"]
    S6 --> S7["Step 7: Attribute Hack Decommissioning\n(Remove [style*='...'] !important overrides once inline styles are eliminated)"]
```

1. **Step 1: Low-Risk Cleanup (Dead CSS)**  
   Verify and cleanly archive `src/App.css`.
2. **Step 2: Embedded `<style>` Keyframe Extraction**  
   Move `@keyframes skeleton-loading` and `@keyframes spin` from component `<style>` tags into `src/index.css`.
3. **Step 3: Form Element & Input Class Extraction**  
   Extract recurring `const inputStyle` objects across 23 files into `.glass-input` and `.glass-select`.
4. **Step 4: Container Surface & Stat Card Migration**  
   Replace remaining `const surface` boilerplate across secondary pages with `<GlassCard>` and `<StatCard>`.
5. **Step 5: Dialog & Modal Overlay Consolidation**  
   Migrate repeated `position: 'fixed'` dialogs into `<Modal>`.
6. **Step 6: Dense Data Table Class Extraction**  
   Migrate recurring `th`/`td` styles into clean `.glass-table` / `.audit-data-table` classes.
7. **Step 7: Decommission Attribute Overrides**  
   Once inline colors and backgrounds are replaced with semantic CSS variables, safely remove the `[style*="..."] !important` attribute hacks from `src/index.css`.

---

## Section 11 — Acceptance Criteria for Future Refactoring

Before any CSS externalization in subsequent phases is approved, it must satisfy all of the following:

1. **Zero Visual Shift:** Computed layout, box model, colors, border-radii, and shadows must match the baseline pixel-for-pixel in both Light and Dark themes.
2. **Theme Reactivity:** Switching theme in the Profile/Settings panel must immediately update all screens without DOM flash or reload.
3. **Test Suite Integrity:** All 84 unit and integration tests (`node --test test/*.test.mjs`) must continue to pass without modification.
4. **Clean Production Build:** `npm run build` must succeed in < 2.0s with zero Rollup/Vite chunk warnings.
5. **Form Readability Invariant:** Native dropdown options, inputs, and textareas must remain high-contrast and opaque against translucent glass surfaces.
6. **Data Matrix Invariant:** Calculation formulas, masked student PRNs, and table sorting orders must remain untouched.

---

## Section 12 — Uncertainties and Follow-Up Checks

1. **Print Stylesheet Isolation:**  
   `QuickAnalysisDashboard.jsx` contains embedded print CSS. Follow-up check: confirm that moving this to a `@media print` section in external CSS produces identical multi-page PDF exports via `jspdf` / `html-to-image`.
2. **Chatbot Widget Isolation:**  
   `EmmuWidget.css` and `EmmuChatModal.css` are large (1,700+ lines). Follow-up check: verify whether any chatbot utility class names could ever collide with main application classes (currently prevented by `.emmu-*` scoping).
3. **Inline Specificity Interaction:**  
   When replacing inline styles that were previously targeted by `[data-theme="dark"] [style*="..."] !important`, confirm that the replacement class correctly inherits the dark token without losing contrast.
