/**
 * Shared backdrop & Esc-key close helper for modals & drawers.
 * - Clicking outside closes cleanly (ignoring drag-out text selection).
 * - Pressing Esc anywhere closes the topmost mounted modal unless an inner
 *   dropdown already handled Escape (via e.preventDefault()).
 */
let escapeListenerAttached = false;

function ensureGlobalEscapeListener() {
  if (escapeListenerAttached || typeof window === 'undefined') return;
  escapeListenerAttached = true;

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const modals = Array.from(document.querySelectorAll('[data-ssm-modal="1"]')).filter(
      (el) => typeof el.__ssmEscapeClose === 'function' && el.getBoundingClientRect().width > 0
    );
    if (modals.length === 0) return;

    // Pick topmost by z-index, breaking ties by DOM order (last rendered wins)
    let topEl = modals[0];
    let topZ = parseInt(window.getComputedStyle(topEl).zIndex || '0', 10) || 0;
    for (let i = 1; i < modals.length; i++) {
      const el = modals[i];
      const z = parseInt(window.getComputedStyle(el).zIndex || '0', 10) || 0;
      if (z >= topZ) {
        topZ = z;
        topEl = el;
      }
    }

    if (topEl && typeof topEl.__ssmEscapeClose === 'function') {
      e.preventDefault();
      topEl.__ssmEscapeClose();
    }
  });
}

export function backdropCloseProps(onClose) {
  ensureGlobalEscapeListener();
  return {
    'data-ssm-modal': '1',
    ref: (el) => {
      if (el) el.__ssmEscapeClose = onClose;
    },
    onMouseDown: (e) => {
      if (e.target === e.currentTarget) {
        e.currentTarget.dataset.backdropDown = '1';
      } else {
        delete e.currentTarget.dataset.backdropDown;
      }
    },
    onClick: (e) => {
      if (e.target !== e.currentTarget) return;
      if (e.currentTarget.dataset.backdropDown === '1' || e.detail === 0) {
        delete e.currentTarget.dataset.backdropDown;
        if (onClose) onClose();
      }
    }
  };
}
