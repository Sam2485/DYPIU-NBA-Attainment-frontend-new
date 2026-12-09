import React from 'react';

/**
 * Normalizes status strings from OBE workflows to badge variants.
 */
function normalizeStatusToVariant(status) {
  if (!status || typeof status !== 'string') return 'neutral';
  const s = status.trim().toLowerCase();

  if (['met', 'approved', 'active', 'completed', 'success', 'passed'].includes(s)) {
    return 'success';
  }
  if (['pending', 'in progress', 'in_progress', 'in-progress', 'needs revision', 'revision', 'warning'].includes(s)) {
    return 'warning';
  }
  if (['unmet', 'rejected', 'inactive', 'failed', 'danger', 'error'].includes(s)) {
    return 'danger';
  }
  if (['info', 'submitted', 'review', 'draft', 'evaluating'].includes(s)) {
    return 'info';
  }
  return 'neutral';
}

/**
 * Badge - Standardized status pill badge with glassmorphism styling.
 * Supports explicit variants or status inference from OBE domain terms.
 */
export default function Badge({
  children,
  status,
  variant, // 'success' | 'warning' | 'danger' | 'info' | 'neutral'
  className = '',
  style = {},
  dot = false,
  ...props
}) {
  const resolvedVariant = variant || (status ? normalizeStatusToVariant(status) : 'info');

  const variantClasses = {
    success: 'glass-badge-success',
    warning: 'glass-badge-warning',
    danger: 'glass-badge-danger',
    info: 'glass-badge-info',
    neutral: 'glass-badge-neutral',
  };

  const badgeClass = variantClasses[resolvedVariant] || 'glass-badge-neutral';

  const content = children !== undefined ? children : (status || '');

  return (
    <span
      className={`glass-badge ${badgeClass} ${className}`.trim()}
      style={style}
      {...props}
    >
      {dot && <span className="glass-badge-dot" />}
      {content}
    </span>
  );
}
