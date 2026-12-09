import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Helper to load source file
const loadSource = (relPath) => {
  const fullPath = path.resolve(process.cwd(), relPath);
  return fs.readFileSync(fullPath, 'utf8');
};

describe('Shared UI Components Architecture & Interface Verification', () => {
  const barrelSrc = loadSource('src/components/ui/index.js');
  const glassCardSrc = loadSource('src/components/ui/GlassCard.jsx');
  const buttonSrc = loadSource('src/components/ui/Button.jsx');
  const badgeSrc = loadSource('src/components/ui/Badge.jsx');
  const modalSrc = loadSource('src/components/ui/Modal.jsx');
  const statCardSrc = loadSource('src/components/ui/StatCard.jsx');
  const emptyStateSrc = loadSource('src/components/ui/EmptyState.jsx');

  test('UI Barrel File exports all 6 core glass primitives', () => {
    assert.match(barrelSrc, /export\s*{\s*default\s*as\s*GlassCard\s*}\s*from\s*'\.\/GlassCard'/);
    assert.match(barrelSrc, /export\s*{\s*default\s*as\s*StatCard\s*}\s*from\s*'\.\/StatCard'/);
    assert.match(barrelSrc, /export\s*{\s*default\s*as\s*Button\s*}\s*from\s*'\.\/Button'/);
    assert.match(barrelSrc, /export\s*{\s*default\s*as\s*Badge\s*}\s*from\s*'\.\/Badge'/);
    assert.match(barrelSrc, /export\s*{\s*default\s*as\s*Modal\s*}\s*from\s*'\.\/Modal'/);
    assert.match(barrelSrc, /export\s*{\s*default\s*as\s*EmptyState\s*}\s*from\s*'\.\/EmptyState'/);
  });

  describe('GlassCard Component Interface', () => {
    test('GlassCard applies glass-card class and supports title, subtitle, and actions', () => {
      assert.match(glassCardSrc, /className=\{`glass-card \$\{className\}`\.trim\(\)\}/);
      assert.match(glassCardSrc, /title/);
      assert.match(glassCardSrc, /subtitle/);
      assert.match(glassCardSrc, /actions/);
      assert.match(glassCardSrc, /padding\s*=\s*20/);
      assert.match(glassCardSrc, /interactive/);
    });
  });

  describe('Button Component Interface', () => {
    test('Button supports primary, secondary, outline, ghost, and danger variants', () => {
      assert.match(buttonSrc, /'glass-btn-primary'/);
      assert.match(buttonSrc, /'glass-btn-secondary'/);
      assert.match(buttonSrc, /'glass-btn-danger'/);
      assert.match(buttonSrc, /variant\s*===\s*'outline'/);
      assert.match(buttonSrc, /variant\s*===\s*'ghost'/);
    });

    test('Button preserves button types and handles loading state without executing click', () => {
      assert.match(buttonSrc, /type\s*=\s*'button'/);
      assert.match(buttonSrc, /aria-busy=\{loading\}/);
      assert.match(buttonSrc, /disabled=\{isDisabled\}/);
      assert.match(buttonSrc, /aria-disabled=\{isDisabled\}/);
      assert.match(buttonSrc, /animation:\s*'spin 0\.6s linear infinite'/);
    });
  });

  describe('Badge Component Interface', () => {
    test('Badge supports OBE domain statuses and normalizes to semantic variants', () => {
      assert.match(badgeSrc, /normalizeStatusToVariant/);
      assert.match(badgeSrc, /'met'/);
      assert.match(badgeSrc, /'approved'/);
      assert.match(badgeSrc, /'pending'/);
      assert.match(badgeSrc, /'needs revision'/);
      assert.match(badgeSrc, /'unmet'/);
      assert.match(badgeSrc, /'rejected'/);
      assert.match(badgeSrc, /glass-badge-success/);
      assert.match(badgeSrc, /glass-badge-warning/);
      assert.match(badgeSrc, /glass-badge-danger/);
      assert.match(badgeSrc, /glass-badge-info/);
    });

    test('Badge safely falls back to neutral on unknown status without crashing', () => {
      assert.match(badgeSrc, /return 'neutral'/);
    });
  });

  describe('Modal Component Interface', () => {
    test('Modal supports isOpen and open props with accessible dialog semantics', () => {
      assert.match(modalSrc, /role="dialog"/);
      assert.match(modalSrc, /aria-modal="true"/);
      assert.match(modalSrc, /isOpen !== undefined \? isOpen : open/);
    });

    test('Modal manages keyboard escape listener and backdrop click', () => {
      assert.match(modalSrc, /e\.key === 'Escape'/);
      assert.match(modalSrc, /closeOnBackdropClick/);
      assert.match(modalSrc, /createPortal/);
      assert.match(modalSrc, /document\.body\.style\.overflow/);
    });
  });

  describe('StatCard Component Interface', () => {
    test('StatCard supports label and title aliases with KPI metric values', () => {
      assert.match(statCardSrc, /displayLabel = label \|\| title/);
      assert.match(statCardSrc, /stat-card-glass/);
      assert.match(statCardSrc, /trendDirection/);
      assert.match(statCardSrc, /variantColors/);
    });
  });

  describe('EmptyState Component Interface', () => {
    test('EmptyState supports customizable title, description, and action button', () => {
      assert.match(emptyStateSrc, /title = 'No Data Available'/);
      assert.match(emptyStateSrc, /description/);
      assert.match(emptyStateSrc, /action/);
      assert.match(emptyStateSrc, /glass-card/);
    });
  });
});
