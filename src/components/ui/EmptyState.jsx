import React from 'react';

/**
 * EmptyState - Clean, theme-aware empty state presentation card.
 */
export default function EmptyState({
  title = 'No Data Available',
  description = 'There are no records matching your selected parameters.',
  icon: IconComponent,
  action,
  className = '',
  style = {},
  variant = 'default', // 'default' | 'search' | 'info'
  ...props
}) {
  const iconColors = {
    default: {
      bg: 'var(--brand-subtle)',
      color: 'var(--brand-primary)',
      border: 'rgba(37, 99, 235, 0.22)',
    },
    search: {
      bg: 'var(--status-info-bg)',
      color: 'var(--status-info)',
      border: 'var(--status-info-border)',
    },
    info: {
      bg: 'var(--surface-secondary)',
      color: 'var(--text-secondary)',
      border: 'var(--border-subtle)',
    },
  };

  const currentIconTheme = iconColors[variant] || iconColors.default;

  return (
    <div
      className={`glass-card glass-empty-state ${className}`.trim()}
      style={style}
      {...props}
    >
      {IconComponent && (
        <div
          className="glass-empty-state-icon-box"
          style={{
            background: currentIconTheme.bg,
            color: currentIconTheme.color,
            border: `1px solid ${currentIconTheme.border}`,
          }}
        >
          {!React.isValidElement(IconComponent) &&
          (typeof IconComponent === 'function' ||
            (typeof IconComponent === 'object' && IconComponent !== null && '$$typeof' in IconComponent)) ? (
            <IconComponent size={26} />
          ) : (
            IconComponent
          )}
        </div>
      )}
      <div className="glass-empty-state-text-box">
        <h4 className="glass-empty-state-title">
          {title}
        </h4>
        {description && (
          <p className="glass-empty-state-desc">
            {description}
          </p>
        )}
      </div>
      {action && <div className="glass-empty-state-action">{action}</div>}
    </div>
  );
}
