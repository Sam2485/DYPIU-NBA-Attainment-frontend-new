import React from 'react';

/**
 * Button - Standardized iOS-styled interactive button primitive.
 * Supports primary, secondary, outline, ghost, and danger variants with size options.
 */
export default function Button({
  children,
  variant = 'primary', // 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
  size = 'md', // 'sm' | 'md' | 'lg'
  icon: IconComponent,
  iconPosition = 'left', // 'left' | 'right'
  disabled = false,
  loading = false,
  className = '',
  style = {},
  type = 'button',
  onClick,
  ...props
}) {
  const sizeClass = size === 'sm' ? 'glass-btn-sm' : size === 'lg' ? 'glass-btn-lg' : 'glass-btn-md';

  const variantClass =
    variant === 'primary'
      ? 'glass-btn-primary'
      : variant === 'secondary'
      ? 'glass-btn-secondary'
      : variant === 'danger'
      ? 'glass-btn-danger'
      : variant === 'outline'
      ? 'glass-btn-outline'
      : variant === 'ghost'
      ? 'glass-btn-ghost'
      : '';

  const isDisabled = disabled || loading;

  const renderIcon = () => {
    if (!IconComponent) return null;
    if (React.isValidElement(IconComponent)) {
      return IconComponent;
    }
    const iconSize = size === 'sm' ? 14 : size === 'lg' ? 18 : 16;
    if (
      typeof IconComponent === 'function' ||
      (typeof IconComponent === 'object' && IconComponent !== null && '$$typeof' in IconComponent)
    ) {
      return <IconComponent size={iconSize} />;
    }
    return IconComponent;
  };

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-disabled={isDisabled}
      aria-busy={loading}
      onClick={isDisabled ? undefined : onClick}
      className={`glass-btn ${variantClass} ${sizeClass} ${className}`.trim()}
      style={style}
      {...props}
    >
      {loading ? (
        <span
          className="glass-btn-spinner"
          style={{
            animation: 'spin 0.6s linear infinite',
          }}
        />
      ) : (
        iconPosition === 'left' && renderIcon()
      )}
      {children}
      {!loading && iconPosition === 'right' && renderIcon()}
    </button>
  );
}
