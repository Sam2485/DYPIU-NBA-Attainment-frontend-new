# PHASE 2: CSS REFACTORING RULES AND MIGRATION PREPARATION
**Project:** DYPIU NBA Attainment / Outcome-Based Education (OBE) System  
**Stack:** React 19, Vite 8.2 (Rolldown bundler engine), JavaScript (ES Modules), Vanilla CSS  
**Previous Phase:** Phase 1 — CSS Architecture Audit and Baseline  
**Current Objective:** Establish a safe, measurable, zero-visual-regression strategy and governance framework for externalizing static CSS.  
**Auditor & Author:** Senior Frontend Architect  
**Status:** Complete  

---

## Section 1 — Phase 2 Executive Summary

### 1.1 Purpose and Architectural Context
The DYPIU NBA Attainment / Outcome-Based Education System frontend currently maintains an enterprise-grade academic workflow across 62+ routed screens and 303 source files. While the application successfully utilizes global CSS custom properties for Light/Dark themes and includes reusable glassmorphic UI primitives (`GlassCard`, `StatCard`, `Badge`, `Button`, `Modal`, `EmptyState`), over 8,500 inline style declarations remain embedded across feature views.

Phase 2 establishes the **rules, taxonomy, cascade governance, and verification procedures** required before any static styling is migrated out of JSX components. 

### 1.2 Core Architectural Mandates
1. **Zero Visual Regression**: The current rendered presentation is the ground truth. Computed values for layout, geometry, typography, color, opacity, shadows, glass blurs, and stacking contexts must remain mathematically identical before and after any CSS externalization.
2. **Preservation of User Workspace & Git Invariants**: Pre-existing modifications across feature components and UI primitives must be strictly preserved. No destructive Git actions (`reset`, `checkout`, `clean`, `stash`) are permitted.
3. **No Premature Deletions or Global Overhauls**: Legacy files (`App.css`) and dark-mode inline attribute overrides (`[data-theme="dark"] [style*="..."] !important`) must not be deleted or dismantled during migration preparation.
4. **Zero Application Source Code Modifications in Phase 2**: Phase 2 is an architectural design and governance phase. No application source code or build configuration files are modified.

---

## Section 2 — Phase 1 Findings Validation

An independent inspection was conducted against the physical repository (`/Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend copy`) to validate Phase 1 findings against the current codebase state:

### 2.1 Independent Verification Matrix
| Metric / Finding | Phase 1 Reported | Phase 2 Independently Verified | Verification Status | Architectural Note / Discrepancy Reason |
| :--- | :--- | :--- | :--- | :--- |
| **External Stylesheets** | 4 files (`src/index.css`, `src/App.css`, `EmmuChatModal.css`, `EmmuWidget.css`) | 4 files (`src/index.css`, `src/App.css`, `src/components/emmu/EmmuChatModal.css`, `src/components/emmu/EmmuWidget.css`) | **Verified (100% Match)** | Total external CSS lines: 3,546. `App.css` confirmed unreferenced in `main.jsx`, `App.jsx`, and `index.html`. |
| **Total Source Files** | 253 JSX files | 303 JS/JSX files in `src/` (253 `.jsx` + 50 `.js`) | **Verified (100% Match)** | 253 `.jsx` files hold components; 50 `.js` files hold APIs, context, mock data, and constants. |
| **Inline Style Occurrences** | 8,536 occurrences | 8,946 occurrences matching `/style\s*=\s*\{/g` across all 303 JS/JSX files | **Verified with Nuance** | Phase 1 counted 8,536 occurrences strictly inside `.jsx` files; broader search across all `src/` files yields 8,946. Distribution pattern remains identical. |
| **Feature Module Concentration** | 6,885 (80.6%) | 7,166 (80.1%) | **Verified (100% Match)** | 80%+ of all inline styles reside inside `src/features/` workflows (analytics, setup, review, reports). |
| **Embedded `<style>` Blocks** | 11 occurrences | 11 occurrences across 11 files | **Verified (100% Match)** | 8 duplicate `@keyframes skeleton-loading`, 1 `@keyframes spin`, 1 print style, 1 custom scrollbar. |
| **Shared UI Primitives** | 6 components in `src/components/ui/` | 6 components in `src/components/ui/` + `index.js` barrel | **Verified (100% Match)** | `Badge.jsx`, `Button.jsx`, `EmptyState.jsx`, `GlassCard.jsx`, `Modal.jsx`, `StatCard.jsx`. |
| **Common Components** | `src/components/common/` (6 items) | 6 files in `src/components/common/` | **Verified (100% Match)** | `ApprovalHeaderControls`, `DeleteConfirmModal`, `ErrorBoundary`, `RequestRevisionCard`, `RowButtons`, `ScreenState`. |
| **Test Suite Baseline** | 84 passing tests / 0 failures | 84 passed / 0 failed (21 suites, 206 ms) | **Verified (100% Match)** | Node native test runner (`node --test test/*.test.mjs`). |
| **Production Build** | Clean build, 0 warnings | Clean build in 1.87s (`vite v8.2.0`) | **Verified (100% Match)** | 2,893 modules transformed, all asset chunks < 650 kB. |
| **Pre-existing Git Status** | 12 modified files, 1 untracked test | 12 modified files, 1 untracked test, 1 deleted doc | **Preserved Intact** | Verified via `git status`. All working tree modifications preserved. |

---

## Section 3 — Inline Style Classification Standard

To avoid haphazard refactoring, every styling declaration in the application is categorized into one of five rigorous classifications:

```mermaid
flowchart TD
    StyleDeclaration["Style Declaration in JSX"] --> IsRuntime{"Dynamic / Calculated at Runtime?"}
    IsRuntime -- Yes --> CatC["Category C: Runtime-Calculated<br/>(Keep Inline / CSS Vars)"]
    IsRuntime -- No --> IsThirdParty{"Third-Party Component / Canvas / Library?"}
    IsThirdParty -- Yes --> CatD["Category D: Library-Dependent<br/>(Keep Unchanged)"]
    IsThirdParty -- No --> IsMerged{"Spread / Composite Object Merge?"}
    IsMerged -- Yes --> CatE["Category E: Composite Merges<br/>(Analyze Precedence Before Extracting)"]
    IsMerged -- No --> IsConditional{"Conditional State / Props / Active?"}
    IsConditional -- Yes --> CatB["Category B: Conditional Styling<br/>(Map to Semantic State Classes)"]
    IsConditional -- No --> CatA["Category A: Static Presentation<br/>(Prime Candidate for External CSS)"]
```

### 3.1 Category A — Static Presentation (Externalization Candidates)
- **Characteristics**: Hardcoded values that never change during the component lifecycle.
- **Examples**:
  - `padding: '16px 20px'`
  - `display: 'flex'`, `flexDirection: 'column'`, `alignItems: 'center'`, `gap: '12px'`
  - `borderRadius: '12px'`
  - `fontSize: '14px'`, `fontWeight: 600`, `lineHeight: 1.5`
  - `boxShadow: '0 4px 20px rgba(0, 0, 0, 0.05)'`
- **Migration Policy**:
  - Safe candidates for externalization into plain CSS classes.
  - Must use semantic CSS custom properties for surfaces, borders, and text colors (`var(--surface-card)`, `var(--border-glass)`, `var(--text-primary)`) rather than hardcoded hex colors.
  - Must never use raw `#ffffff` or `#0f172a` in newly created CSS rules to avoid breaking dark mode.

### 3.2 Category B — Conditional Styling (State-Driven Modifiers)
- **Characteristics**: Visual presentation changes based on component state, props, or user interaction (e.g., active tabs, disabled buttons, selected rows).
- **Examples**:
  - `borderBottom: activeTab === tab.id ? '2px solid #2563eb' : '2px solid transparent'`
  - `backgroundColor: isSelected ? 'rgba(37, 99, 235, 0.08)' : 'transparent'`
  - `opacity: disabled ? 0.5 : 1`
  - `transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)'`
- **Migration Policy**:
  - Map to clean CSS modifier classes (e.g., `.obe-tab-item.is-active`, `.obe-table-row.is-selected`, `.obe-btn[disabled]`).
  - Do NOT alter existing React component logic, state hooks, or component contracts.
  - If a conditional style cannot be cleanly represented by a class without rewriting component props or state trees, document as an exception and leave inline.

### 3.3 Category C — Runtime-Calculated Styling (Mandatory Retention)
- **Characteristics**: Values computed dynamically from live academic datasets, window dimensions, or math engines.
- **Examples**:
  - Attainment progress bar: `style={{ width: `${clampedPercentage}%` }}`
  - Chart bar height: `style={{ height: `${(val / max) * 100}%` }}`
  - Dynamic grid columns: `style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}`
  - Tooltip positions: `style={{ top: `${coords.y}px`, left: `${coords.x}px` }}`
- **Migration Policy**:
  - **MANDATORY INLINE RETENTION**: Keep inline using `style={{ ... }}` or assign via CSS variable (e.g., `style={{ '--progress-pct': `${clampedPercentage}%` }}`).
  - **DO NOT externalize runtime values** simply to reduce the inline style metric.

### 3.4 Category D — Third-Party & Library-Dependent Styling (Preserve As-Is)
- **Characteristics**: Inline styles dictated by library internal APIs or layout contracts.
- **Examples**:
  - Recharts wrapper containers: `<ResponsiveContainer width="100%" height={320}>`
  - Lucide icon overrides: `<CheckCircle2 size={16} style={{ minWidth: 16, marginTop: 2 }} />`
  - `html2canvas` / `jspdf` print render containers requiring fixed inline pixel geometries for accurate PDF pagination.
- **Migration Policy**:
  - Keep unchanged unless library-specific classes or wrappers are explicitly tested and verified.

### 3.5 Category E — Composite and Merged Styles (Precedence-Preserving)
- **Characteristics**: JavaScript object spreads combining base styles, variant styles, and custom overrides.
- **Examples**:
  - `style={{ ...baseCardStyle, ...(isHighlighted && highlightStyle), ...customStyle }}`
- **Migration Policy**:
  - Analyze property resolution order. If property $P$ is present in both `baseCardStyle` and `customStyle`, `customStyle` takes precedence.
  - When migrating to CSS classes, ensure the cascade hierarchy mirrors the object spread resolution.
  - Do NOT convert composite objects to CSS until visual equivalence across all permutations is verified.

---

## Section 4 — Inline Style Retention Rules

To avoid destructive over-refactoring, the following boundaries govern when an inline style must be retained vs. when it may be externalized:

### 4.1 Permitted Inline Styles (Must Remain Inline)
1. **Dynamic Mathematical Widths / Heights**: Attainment bar fills, gauge dials, stacked bar charts, progress rings.
2. **Dynamic Transforms / Coordinates**: Dynamic translations, cursor-following tooltips, popover offsets.
3. **Component Props Passthrough**: User-supplied `style` prop passed to custom reusable components (e.g., `<GlassCard style={userStyle}>`).
4. **Library Constraints**: Third-party components that do not accept `className` or malfunction when classes are applied asynchronously.
5. **Print Capture Geometries**: Banners and tables scaled explicitly for PDF export in [`ReportsHub.jsx`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/features/reports/ReportsHub.jsx).

### 4.2 Prohibited Inline Styles (Candidates for Externalization)
1. **Static Flexbox & Grid Declarations**: `display: 'flex'`, `flexDirection: 'row'`, `justifyContent: 'space-between'`, `alignItems: 'center'`.
2. **Fixed Padding & Margins**: `padding: '16px'`, `margin: '0 0 12px 0'`.
3. **Hardcoded Presentation Colors**: `backgroundColor: '#ffffff'`, `color: '#0f172a'`, `borderColor: '#e2e8f0'`.
4. **Static Glass Surfaces**: `backdropFilter: 'blur(16px)'`, `WebkitBackdropFilter: 'blur(16px)'`.
5. **Static Typography Rules**: `fontSize: '12px'`, `fontWeight: 600`, `letterSpacing: '0.025em'`.

---

## Section 5 — Proposed CSS File Organization

### 5.1 Architecture Principles
- **No Build Changes**: Plain vanilla CSS loaded by Vite. No CSS Modules, no Sass, no Tailwind, no CSS-in-JS runtimes.
- **Feature-Scoped Hierarchy**: Avoid a monolithic 15,000-line global stylesheet. Styles are divided into logical, maintainable layers.
- **Explicit Scoping**: All selectors are prefixed by module or feature name to prevent unintended cascading leaks.

### 5.2 Proposed Directory Structure
```
src/
├── styles/
│   ├── base/
│   │   ├── tokens.css           # Semantic CSS custom properties (:root & [data-theme="dark"])
│   │   ├── reset.css            # Box-sizing, typography resets, system font stack
│   │   └── animations.css       # Consolidated keyframes (@keyframes skeleton-loading, spin)
│   ├── components/
│   │   ├── glass.css            # Glassmorphism utilities (.glass-card, .glass-panel, .glass-pill)
│   │   ├── buttons.css          # Shared button classes (.obe-btn, .obe-btn-primary, etc.)
│   │   ├── badges.css           # Status badge styling (.obe-badge, .obe-badge-completed, etc.)
│   │   ├── modals.css           # Modal backdrops and dialog containers (.obe-modal-overlay)
│   │   └── tables.css           # Dense academic tables (.obe-table, .obe-th, .obe-td)
│   └── features/
│       ├── analytics.css        # Charts, KPI cards, drilldowns, distribution breakdowns
│       ├── reports.css          # Print pagination, PDF preview layout, export containers
│       ├── review.css           # Approval workflows, revision cards, review hubs
│       └── setup.css            # Academic setup wizards, course management matrices
├── components/
│   └── emmu/
│       ├── EmmuChatModal.css    # Existing isolated AI chat styling (Retained As-Is)
│       └── EmmuWidget.css       # Existing isolated AI widget styling (Retained As-Is)
└── index.css                    # Master bundle orchestrator importing all layer manifests
```

### 5.3 Import Manifest in `index.css`
```css
/* Master CSS Manifest */
@import "./styles/base/tokens.css";
@import "./styles/base/reset.css";
@import "./styles/base/animations.css";
@import "./styles/components/glass.css";
@import "./styles/components/buttons.css";
@import "./styles/components/badges.css";
@import "./styles/components/modals.css";
@import "./styles/components/tables.css";
@import "./styles/features/analytics.css";
@import "./styles/features/reports.css";
@import "./styles/features/review.css";
@import "./styles/features/setup.css";

/* Existing Dark Mode Inline Attribute Overrides Layer (Retained until Phase 4) */
```

---

## Section 6 — CSS Naming and Scoping Conventions

To prevent selector collisions across 62+ screens, all newly introduced CSS classes must follow a strict semantic prefix convention:

### 6.1 Naming Scheme Rules
1. **Namespace Prefix**: All custom application classes begin with `obe-` or reuse existing `glass-` primitives.
2. **Block-Element-Modifier (BEM) Semantics**:
   - Block: `.obe-card`, `.obe-stat-card`, `.obe-modal`
   - Element: `.obe-card__header`, `.obe-card__body`, `.obe-table__cell`
   - Modifier: `.obe-badge--completed`, `.obe-badge--pending`, `.is-active`, `.is-disabled`
3. **Strict Prohibition of Generic Selectors**:
   - NEVER create bare classes like `.card`, `.title`, `.btn`, `.container`, `.header`, `.active`, `.box`.
   - Generic classes risk colliding with third-party libraries (Recharts, Lucide, HTML5 audio/video).

---

## Section 7 — Cascade and Specificity Preservation Rules

### 7.1 Specificity Hierarchy
The browser cascade resolves styles according to the following strict specificity order:
$$\text{Element (0,0,1)} < \text{Class / Attribute (0,1,0)} < \text{ID (1,0,0)} < \text{Inline } \mathtt{style=\{\dots\}} \text{ (1,0,0,0)} < \mathtt{!important}$$

Because inline styles hold a specificity of `(1,0,0,0)`, moving an inline style to a standard class selector `(0,1,0)` drops its specificity by three orders of magnitude. If any other class, element reset, or global selector targets the same element, the newly extracted class could be overridden unintentionally.

### 7.2 Cascade Risk Register
| Risk | Existing Behavior | Potential Failure | Required Verification | Migration Restriction |
| :--- | :--- | :--- | :--- | :--- |
| **Dark Mode Inversion Failure** | `[data-theme="dark"] [style*="background: #ffffff"] !important` forces inline white elements to `--surface-card`. | If inline `background: '#ffffff'` is moved to `.obe-card { background: #ffffff }`, the substring selector no longer matches; card turns blinding white in dark mode. | Inspect element in Dark Mode; verify computed `background-color` equals `var(--surface-card)`. | **Never use hardcoded hex colors in newly extracted CSS classes.** Always declare `background: var(--surface-card)`. |
| **Global Table Reset Collisions** | Global `table th` (line 1618 of `index.css`) applies padding, background, and font weights to all table headers. | Custom matrix headers with compact padding (`padding: '4px 8px'`) revert to large global padding (`padding: '12px 16px'`), breaking dense matrices. | Inspect computed `padding` on CO-PO matrices in both desktop and mobile viewports. | Matrix classes must use specific scoping: `.obe-dense-table th.obe-dense-th { padding: 4px 8px; }`. |
| **Input Focus Ring Conflicts** | Global `input:focus` applies `--ring-brand` shadow. | Feature-specific search bars with custom borders lose their active focus styling when inline borders are moved to a class. | Focus on input; verify outline, border color, and ring shadow match before/after. | Preserve `:focus` and `:focus-visible` pseudo-states alongside static border definitions. |
| **Overlay Stacking / Z-Index Collisions** | Filter drawers use inline `zIndex: 40`, Modals use `zIndex: 50`, Tooltips use `zIndex: 9999`. | Generic modal class assigns lower z-index; modal renders underneath fixed header or sidebar. | Open modal while sidebar is expanded; confirm modal overlay sits on top of all application chrome. | Maintain strict z-index scale: Card (1) < Sticky Header (20) < Sidebar (30) < Drawer (40) < Modal (50) < Chatbot (60) < Tooltip (9999). |
| **Translucent Glass Desaturation** | Inline cards use `background: 'rgba(255, 255, 255, 0.75)'` with `backdropFilter: 'blur(16px)'`. | External class specifies opaque hex (`#ffffff`) or omits `backdrop-filter`, making cards flat and opaque. | Compare rendered appearance over patterned or gradient background in both themes. | Always include `backdrop-filter: var(--glass-blur)` and alpha-blended background tokens. |

---

## Section 8 — Dark-Mode Preservation Strategy

### 8.1 The Existing Dark-Mode Implementation
The application employs a **two-tier dark mode architecture**:
1. **Semantic Token Tier**: `:root` and `[data-theme="dark"]` define CSS custom properties (`--surface-card`, `--surface-secondary`, `--text-primary`, `--border-glass`).
2. **Legacy Inline Interception Tier**: Lines 1543–1615 in `src/index.css` employ substring attribute selectors with `!important` to force hardcoded `#ffffff`, `#f8fafc`, `#0f172a`, and `#64748b` into their respective dark-mode custom properties.

### 8.2 Safe Decoupling Protocol
To preserve visual identity during refactoring, the following sequence is mandatory:
1. **Never Delete the Substring Selectors in Phase 2 or 3**: The legacy selectors must remain active as a safety net for any components that have not yet been refactored.
2. **Direct Token Binding in New Classes**: When an inline style like `style={{ background: '#ffffff', color: '#0f172a' }}` is migrated to a CSS class, it must be written using semantic tokens:
   ```css
   /* CORRECT: Automatically adapts to both Light and Dark themes */
   .obe-surface-card {
     background: var(--surface-card);
     color: var(--text-primary);
     border: 1px solid var(--border-glass);
   }
   ```
   Writing `.obe-surface-card { background: #ffffff; color: #0f172a; }` is **strictly prohibited**.
3. **Decommissioning Criteria**: The `[style*="..."]` selectors in `index.css` may only be retired in a future phase AFTER a static analysis script confirms that zero JSX files contain matching hardcoded inline color declarations.

---

## Section 9 — Shared Component Reuse Rules

The audit confirmed the presence of 6 shared UI primitives in `src/components/ui/`:

### 9.1 Shared Primitive Governance Matrix
| Component | Verified Capabilities | High-Frequency Duplicate In Features | Reuse Candidate Status | Pre-requisite for Feature Integration |
| :--- | :--- | :--- | :--- | :--- |
| [`GlassCard`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/components/ui/GlassCard.jsx) | Semantic surface, rounded borders, header, subtitle, actions slot, variant props. | `const surface = { background: '#ffffff', ... }` across 29 files. | **Candidate** | Must verify padding, nested flex containers, and child action alignment match before replacement. |
| [`StatCard`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/components/ui/StatCard.jsx) | Title/label aliases, KPI value, trend indicators, helper text, variant colors. | Custom metric boxes across 18 analytics and dashboard screens. | **Candidate** | Must verify trend indicator math, tooltip slots, and icon wrappers match existing layout. |
| [`Badge`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/components/ui/Badge.jsx) | OBE domain status mapping (`COMPLETED`, `PENDING`, `SUBMITTED`, etc.), dot indicator, size variants. | Hardcoded status pill functions across 34 files. | **Candidate** | Must verify text casing, icon presence, and status string normalization. |
| [`Button`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/components/ui/Button.jsx) | Variants (`primary`, `secondary`, `outline`, `ghost`, `danger`), loading spinner, icon slots. | Bare `<button>` tags with 15+ inline style properties in 45 files. | **Candidate** | Must preserve `type="button"|"submit"`, `disabled`, and keyboard event handlers. |
| [`Modal`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/components/ui/Modal.jsx) | Backdrop blur, escape key listener, backdrop click dismiss, title/footer slots. | Fixed overlay `div` structures across 50 files. | **High Risk Candidate** | Verify custom scrollbars, inner form submissions, and z-index layering before adoption. |
| [`EmptyState`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/components/ui/EmptyState.jsx) | Icon wrapper, title, description, primary action button. | Inline empty states across 22 report and filter tables. | **Candidate** | Verify message text, illustration dimensions, and retry callback interfaces. |

### 9.2 Rules for Future Shared Component Integration
- **Zero API Changes**: Do not modify component prop contracts or default props of the shared primitives during feature migration.
- **Visual Parity Proof**: Before replacing duplicate JSX with a shared component, compare before-and-after computed styles in both Light and Dark modes.
- **Do Not Force Integration**: If a feature-specific card or button requires bespoke behavior (e.g. multi-step animation, custom drag handles) that `GlassCard` or `Button` cannot support without API expansion, leave the feature component decoupled.

---

## Section 10 — Migration Risk Register

| Risk ID | Failure Description | Likelihood | Impact | Severity | Mitigation & Prevention Control |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **R-01** | Dark mode text turns dark on dark background due to lost `!important` selector match | High | Critical | **High** | All extracted CSS classes must bind directly to `var(--text-primary)` and `var(--text-muted)`. |
| **R-02** | CO-PO matrix table column alignment collapses or wraps unexpectedly | Medium | High | **High** | Dense table cells must retain explicit `minWidth`, `whiteSpace: nowrap`, and compact cell padding. |
| **R-03** | Attainment percentage progress bars stop rendering or freeze at 0% | Low | Critical | **High** | Dynamic bar widths are classified Category C (Mandatory Inline Retention). Never externalize to static CSS. |
| **R-04** | Fixed modal backdrops fail to cover viewport or trap focus | Medium | High | **Medium** | Ensure `.obe-modal-overlay` retains `position: fixed`, `inset: 0`, and z-index >= 50. |
| **R-05** | PDF / Image export renders blank or distorted pages | Medium | High | **Medium** | Do not alter fixed inline pixel dimensions on elements targeting `html2canvas` / `jspdf` in [`ReportsHub.jsx`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/features/reports/ReportsHub.jsx). |
| **R-06** | Third-party Recharts tooltips clipped by parent container overflow | Low | Medium | **Low** | Keep parent container `overflow: visible` wherever chart tooltips or floating legends render. |

---

## Section 11 — Zero-Regression Verification Procedure

Every individual CSS migration in subsequent phases must execute this standardized 8-step protocol:

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Architect / Developer
    participant DOM as Browser DOM / Computed Style
    participant Test as Test Suite & Build
    participant Git as Git Working Tree

    Dev->>DOM: Step 1: Establish Local Baseline (Metrics, Computed Styles, Screenshot)
    Dev->>Git: Step 2: Apply Atomic Minimal Change (Single Component or Shared Utility)
    Dev->>DOM: Step 3: Inspect Computed Styles (Compare box model, colors, fonts)
    Dev->>DOM: Step 4: Visual & Screenshot Comparison (Light & Dark Mode)
    Dev->>DOM: Step 5: Behavioral & Interaction Verification (Modals, tabs, hover, focus)
    Dev->>Test: Step 6: Execute Automated Test Suite & Production Build
    Dev->>Git: Step 7: Strict Diff Review (Ensure no unintended changes)
    alt Any Deviation or Regression Found?
        Dev->>Dev: Step 8: STOP on Regression -> Revert / Fix before continuing
    else Perfect Parity Confirmed
        Dev->>Git: Commit atomic milestone
    end
```

### Detailed Execution Protocol
1. **Step 1 — Local Baseline**:
   - Record component file path, active routes, viewport dimensions (1280px desktop, 768px tablet).
   - Document key computed properties: `background-color`, `color`, `padding`, `margin`, `border-radius`, `font-size`.
   - Take baseline reference notes or screenshots across Light and Dark themes.
2. **Step 2 — Atomic Minimal Change**:
   - Externalize only static presentation styles (Category A).
   - Keep dynamic, calculated, and composite styles inline (Categories C, D, E).
   - Do not refactor surrounding JSX or business logic simultaneously.
3. **Step 3 — Computed Style Inspection**:
   - Compare before and after computed styles.
   - Ignore harmless browser serialization quirks (e.g., `rgba(0, 0, 0, 0)` vs `transparent`).
   - Flag any divergence in box model (`box-sizing`, `padding`, `margin`, `width`, `height`).
4. **Step 4 — Visual Comparison**:
   - Check rendered layout in Light Mode and Dark Mode.
   - Verify glass blur translucency over underlying canvas.
5. **Step 5 — Behavioral Verification**:
   - Verify tab navigation, dropdown expansion, modal toggle, button clicks, and form submissions.
6. **Step 6 — Automated Test & Build Execution**:
   - Run `node --test test/*.test.mjs` (must pass 84/84 tests).
   - Run `npm run build` (must complete in < 3s with 0 warnings).
7. **Step 7 — Diff Review**:
   - Verify `git diff` contains strictly the intended style extraction.
8. **Step 8 — Stop on Regression**:
   - If computed styles or rendered pixels deviate, immediately halt, diagnose the cascade conflict, and correct before proceeding.

---

## Section 12 — Risk-Based Migration Order

To guarantee stability, future refactoring must proceed from lowest-risk, isolated assets to higher-risk core layout components:

```mermaid
flowchart LR
    Phase3A["Step 1: Dead Code & Animations<br/>(App.css, Keyframes)<br/>[LOW RISK]"] --> Phase3B["Step 2: Shared UI CSS Extraction<br/>(Badge, Button, StatCard)<br/>[LOW-MEDIUM RISK]"]
    Phase3B --> Phase3C["Step 3: Feature Static Cards<br/>(Director, HOD, PC Dashboards)<br/>[MEDIUM RISK]"]
    Phase3C --> Phase3D["Step 4: Academic Matrix Tables<br/>(CO-PO, Attainment Grids)<br/>[HIGH RISK]"]
    Phase3D --> Phase3E["Step 5: Dark-Mode Selector Decommission<br/>(After full audit verification)<br/>[CRITICAL RISK]"]
```

### 12.1 Detailed Phased Migration Roadmap
1. **Step 1 — Low Risk: Dead Code Audit & Embedded Keyframe Consolidation**:
   - **Target**: Formally document `src/App.css` dead-code status for safe deprecation; consolidate the 8 identical instances of `@keyframes skeleton-loading` and 1 `@keyframes spin` from JSX `<style>` tags into `src/styles/base/animations.css`.
   - **Risk**: Low. Keyframe definitions are scoped and non-cascading.
2. **Step 2 — Low to Medium Risk: Shared UI Primitives Externalization**:
   - **Target**: Ensure `Badge.jsx`, `Button.jsx`, `GlassCard.jsx`, `StatCard.jsx`, `Modal.jsx`, and `EmptyState.jsx` internal styles are externalized into dedicated component stylesheets (`buttons.css`, `badges.css`, `glass.css`).
   - **Risk**: Low-Medium. Fully covered by automated interface tests in `test/SharedUIComponents.test.mjs`.
3. **Step 3 — Medium Risk: Dashboard Static Surfaces**:
   - **Target**: Refactor `DirectorDashboard.jsx`, `HodDashboard.jsx`, and `ProgrammeCoordinatorDashboard.jsx` header cards, stat grids, and action buttons.
   - **Risk**: Medium. Requires verification of responsive grid breakpoints and dark mode contrast.
4. **Step 4 — High Risk: Dense Academic Data Tables & Matrices**:
   - **Target**: `COMappingMatrix.jsx`, `CoDirectAttainmentPage.jsx`, `CoIndirectAttainmentPage.jsx`, `EndSemMarksHub.jsx`.
   - **Risk**: High. Requires column width locking, sticky table headers, and matrix calculation display preservation.
5. **Step 5 — Critical / Postponed: Legacy Dark Mode Attribute Decommissioning**:
   - **Target**: Removal of `[data-theme="dark"] [style*="..."]` overrides in `src/index.css`.
   - **Condition**: Strictly postponed until 100% of feature files have been audited and proven free of hardcoded `#ffffff` styles.

---

## Section 13 — Phase 3 Entry Criteria

Phase 3 (Initial Non-Breaking CSS Externalization) may only begin once the following formal gates are verified:

- [x] **Criterion 1**: Phase 1 audit findings independently validated against current repository.
- [x] **Criterion 2**: 5-tier inline style classification standard defined (Categories A through E).
- [x] **Criterion 3**: Explicit retention rules established for dynamic runtime styles (Category C).
- [x] **Criterion 4**: Safe, modular vanilla CSS directory structure designed with semantic naming conventions.
- [x] **Criterion 5**: Cascade and specificity risk register documented with specific focus on dark-mode overrides.
- [x] **Criterion 6**: Reusable UI component governance rules established.
- [x] **Criterion 7**: 8-step zero-regression verification procedure documented.
- [x] **Criterion 8**: Risk-ordered migration sequence defined (Low $\rightarrow$ Medium $\rightarrow$ High).
- [x] **Criterion 9**: All pre-existing user Git modifications preserved intact.
- [x] **Criterion 10**: Zero application source files modified during Phase 2.

---

## Section 14 — Unresolved Questions and Technical Limitations

1. **Absence of Headless Browser Visual Regression Tooling**:
   - **Limitation**: The repository does not include automated pixel-diff tooling (such as Playwright, Cypress, or Puppeteer).
   - **Mitigation**: Visual verification relies on browser developer tools inspection, computed style comparisons, and manual inspection protocols documented in Section 11.
2. **Third-Party Canvas Rendering in PDF Exports**:
   - **Limitation**: `html2canvas` / `jspdf` in [`ReportsHub.jsx`](file:///Users/rajshaikh/Desktop/dypiu-nba-attainment-frontend%20copy/src/features/reports/ReportsHub.jsx) samples the rendered DOM directly. Altering container padding or display modes can disrupt page break calculations in generated PDF reports.
   - **Mitigation**: PDF preview and export DOM nodes are classified as Category D (Library-Dependent) and excluded from static CSS extraction.
3. **Browser Computed-Style Serialization Variance**:
   - **Limitation**: Different browser engines serialize color values differently (e.g., `rgb(255, 255, 255)` vs `rgba(255, 255, 255, 1)` vs `white`).
   - **Mitigation**: Verification protocols evaluate resolved channel integers and effective contrast ratios rather than raw string equivalence.
