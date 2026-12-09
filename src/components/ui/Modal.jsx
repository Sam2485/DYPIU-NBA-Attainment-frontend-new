import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Modal - Reusable iOS-styled modal dialog.
 * Handles backdrop click, ESC key, scroll-locking, and glass styling.
 */
export default function Modal({
  open = false,
  isOpen, // alias for open
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 560,
  className = '',
  style = {},
  closeOnBackdropClick = true,
  closeOnEscape = true,
}) {
  const isVisible = isOpen !== undefined ? isOpen : open;
  const titleId = useId();

  useEffect(() => {
    if (!isVisible || !closeOnEscape) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVisible, closeOnEscape, onClose]);

  // Lock body scroll while modal is active
  useEffect(() => {
    if (!isVisible || typeof document === 'undefined') return undefined;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isVisible]);

  if (!isVisible || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      className="glass-modal-backdrop"
      onClick={(e) => {
        if (closeOnBackdropClick && e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      <div
        className={`glass-modal glass-modal-dialog ${className}`.trim()}
        style={{
          maxWidth: typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth,
          ...style,
        }}
      >
        {/* Header */}
        {(title || subtitle || onClose) && (
          <div className="glass-modal-header">
            <div>
              {title && (
                <h2
                  id={titleId}
                  className="glass-modal-title"
                >
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="glass-modal-subtitle">
                  {subtitle}
                </p>
              )}
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="glass-modal-close-btn"
              >
                <X size={16} />
              </button>
            )}
          </div>
        )}

        {/* Content Body */}
        <div className="glass-modal-body">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="glass-modal-footer">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
