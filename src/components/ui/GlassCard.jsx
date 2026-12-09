import React from 'react';

/**
 * GlassCard - Reusable iOS-inspired glassmorphism card container.
 * Theme-aware via CSS variables and .glass-card token.
 */
export default function GlassCard({
  children,
  title,
  subtitle,
  actions,
  className = '',
  style = {},
  padding = 20,
  interactive = false,
  onClick,
  headerStyle = {},
  ...props
}) {
  const isInteractive = interactive || typeof onClick === 'function';

  return (
    <div
      className={`glass-card ${className}`.trim()}
      onClick={onClick}
      style={{
        padding,
        cursor: isInteractive ? 'pointer' : undefined,
        transition: isInteractive ? 'transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease' : undefined,
        ...style,
      }}
      {...props}
    >
      {(title || subtitle || actions) && (
        <div
          className="glass-card-header"
          style={headerStyle}
        >
          <div>
            {title && (
              <h3 className="glass-card-title">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="glass-card-subtitle">
                {subtitle}
              </p>
            )}
          </div>
          {actions && (
            <div className="glass-card-actions">
              {actions}
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
