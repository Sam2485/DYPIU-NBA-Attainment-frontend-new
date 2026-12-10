import React from 'react';

/**
 * StatCard - Standardized KPI & Metric display card.
 * Uses glass surface styling with theme-aware accent and status colors.
 */
export default function StatCard({
  label,
  title, // alias for label
  value,
  trend,
  trendDirection = 'neutral', // 'up' | 'down' | 'neutral'
  subtitle,
  description, // alias for subtitle
  icon: IconComponent,
  variant = 'primary', // 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'purple'
  className = '',
  style = {},
  onClick,
  ...props
}) {
  const displayLabel = label || title || '';
  const displaySubtitle = subtitle || description || '';

  const variantColors = {
    primary: {
      bg: 'var(--brand-subtle)',
      color: 'var(--brand-primary)',
      border: 'rgba(37, 99, 235, 0.22)',
    },
    success: {
      bg: 'var(--status-success-bg)',
      color: 'var(--status-success)',
      border: 'var(--status-success-border)',
    },
    warning: {
      bg: 'var(--status-warning-bg)',
      color: 'var(--status-warning)',
      border: 'var(--status-warning-border)',
    },
    danger: {
      bg: 'var(--status-danger-bg)',
      color: 'var(--status-danger)',
      border: 'var(--status-danger-border)',
    },
    info: {
      bg: 'var(--status-info-bg)',
      color: 'var(--status-info)',
      border: 'var(--status-info-border)',
    },
    purple: {
      bg: 'rgba(147, 51, 234, 0.12)',
      color: '#9333ea',
      border: 'rgba(147, 51, 234, 0.25)',
    },
  };

  const currentVariant = variantColors[variant] || variantColors.primary;

  const trendClass =
    trendDirection === 'up'
      ? 'stat-card-trend-up'
      : trendDirection === 'down'
      ? 'stat-card-trend-down'
      : 'stat-card-trend-neutral';

  return (
    <div
      className={`stat-card-glass ${className}`.trim()}
      onClick={onClick}
      style={{
        cursor: onClick ? 'pointer' : 'default',
        ...style,
      }}
      {...props}
    >
      <div className="stat-card-content">
        {displayLabel && (
          <div className="stat-card-label">
            {displayLabel}
          </div>
        )}
        <div className="stat-card-value">
          {value}
        </div>
        {(trend || displaySubtitle) && (
          <div className={`stat-card-meta ${trendClass}`.trim()}>
            {trend && <span style={{ fontWeight: 800 }}>{trend}</span>}
            {displaySubtitle && <span style={{ color: 'var(--text-muted)' }}>{displaySubtitle}</span>}
          </div>
        )}
      </div>

      {IconComponent && (
        <div
          className="stat-card-icon-box"
          style={{
            background: currentVariant.bg,
            border: `1px solid ${currentVariant.border}`,
            color: currentVariant.color,
          }}
        >
          {!React.isValidElement(IconComponent) &&
          (typeof IconComponent === 'function' ||
            (typeof IconComponent === 'object' && IconComponent !== null && '$$typeof' in IconComponent)) ? (
            <IconComponent size={22} />
          ) : (
            IconComponent
          )}
        </div>
      )}
    </div>
  );
}
