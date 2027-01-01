/**
 * Shared backdrop, Esc-key close, top-most field focus, and Enter-to-next navigation
 * for modals, drawers, and forms.
 * - Clicking outside closes cleanly (ignoring drag-out text selection).
 * - Pressing Esc anywhere closes the topmost mounted modal unless an inner
 *   dropdown already handled Escape (via e.preventDefault()).
 * - Pressing Enter on form/modal fields advances focus sequentially from the
 *   top-most field down to the primary Save/Submit button (unless an open
 *   dropdown or button already handled Enter).
 */
let globalListenersAttached = false;
const lastFocusedBeforeModal = [];

const FOCUSABLE_FIELD_SELECTOR = [
  'input:not([disabled]):not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="file"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[data-ssm-select-trigger="1"]:not([disabled])'
].join(', ');

const isElementVisible = (el) => {
  if (!el || el.disabled) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
};

export function getContainerFocusableFields(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_FIELD_SELECTOR)).filter(
    (el) => isElementVisible(el) && !el.closest('[data-ssm-skip-enter="1"]')
  );
}

export function findContainerSaveButton(container, fallbackModal = null) {
  const roots = [container, fallbackModal].filter(Boolean);
  for (const root of roots) {
    const btns = Array.from(
      root.querySelectorAll('button[type="submit"]:not([disabled]), input[type="submit"]:not([disabled]), [data-ssm-save-btn="1"]:not([disabled])')
    ).filter(isElementVisible);
    if (btns.length > 0) return btns[btns.length - 1];
  }
  return null;
}

export function advanceFormFocus(target, containerOverride = null) {
  if (!target) return false;
  const modalRoot = target.closest('[data-ssm-modal="1"]');
  const formRoot = target.closest('form') || target.closest('[data-ssm-form-nav="1"]');
  const container = containerOverride || formRoot || modalRoot;
  if (!container) return false;

  const fields = getContainerFocusableFields(container);
  const curIdx = fields.indexOf(target);
  if (curIdx === -1) return false;

  if (curIdx + 1 < fields.length) {
    const nextEl = fields[curIdx + 1];
    nextEl.focus();
    if (nextEl.tagName === 'INPUT' && typeof nextEl.select === 'function') {
      try { nextEl.select(); } catch (_) {}
    }
    return true;
  }

  // Last field reached: move focus onto the Save / Submit button so pressing Enter saves
  const saveBtn = findContainerSaveButton(container, modalRoot);
  if (saveBtn) {
    saveBtn.focus();
    return true;
  }
  return false;
}

export function retreatFormFocus(target, containerOverride = null) {
  if (!target) return false;
  const modalRoot = target.closest('[data-ssm-modal="1"]');
  const formRoot = target.closest('form') || target.closest('[data-ssm-form-nav="1"]');
  const container = containerOverride || formRoot || modalRoot;
  if (!container) return false;

  const fields = getContainerFocusableFields(container);
  let curIdx = fields.indexOf(target);
  let prevEl = null;
  if (curIdx > 0) {
    prevEl = fields[curIdx - 1];
  } else if (curIdx === -1) {
    // Support stepping back from non-text controls like buttons (CASH/UPI/Save) or checkboxes
    const before = fields.filter(
      (f) => f !== target && (f.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    );
    if (before.length > 0) prevEl = before[before.length - 1];
  }
  if (!prevEl) return false;

  prevEl.focus();
  if (prevEl.tagName === 'INPUT' && typeof prevEl.setSelectionRange === 'function' && prevEl.type !== 'number' && prevEl.type !== 'checkbox') {
    try {
      const len = prevEl.value.length;
      prevEl.setSelectionRange(len, len);
    } catch (_) {}
  }
  return true;
}

function ensureGlobalModalListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;

    if (e.key === 'Escape') {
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
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
      const target = e.target;
      if (!target || target.nodeType !== 1) return;
      const tag = target.tagName;
      const inputType = String(target.type || '').toLowerCase();
      if (
        tag === 'BUTTON' ||
        tag === 'A' ||
        target.getAttribute('role') === 'button' ||
        (tag === 'INPUT' && ['submit', 'button', 'reset', 'file'].includes(inputType))
      ) {
        return;
      }
      if (target.closest('[data-ssm-no-enter-nav="1"]')) return;
      if (tag === 'TEXTAREA' && target.dataset.enterNewline === '1') return;

      if (!target.closest('form') && !target.closest('[data-ssm-modal="1"]') && !target.closest('[data-ssm-form-nav="1"]')) return;
      if (advanceFormFocus(target)) {
        e.preventDefault();
      }
    }
  });
}

ensureGlobalModalListeners();

export function backdropCloseProps(onClose) {
  ensureGlobalModalListeners();
  const handleClose = () => {
    const prev = lastFocusedBeforeModal.pop();
    if (onClose) onClose();
    if (prev && typeof prev.focus === 'function') {
      setTimeout(() => {
        if (document.body.contains(prev)) {
          try { prev.focus(); } catch (_) {}
        }
      }, 20);
    }
  };
  return {
    role: 'dialog',
    'aria-modal': 'true',
    'data-ssm-modal': '1',
    ref: (el) => {
      if (!el) return;
      el.__ssmEscapeClose = handleClose;
      if (!el.dataset.ssmFocusInit) {
        el.dataset.ssmFocusInit = '1';
        if (document.activeElement && document.activeElement !== document.body && !el.contains(document.activeElement)) {
          lastFocusedBeforeModal.push(document.activeElement);
          if (lastFocusedBeforeModal.length > 8) lastFocusedBeforeModal.shift();
        }
        setTimeout(() => {
          if (!document.body.contains(el)) return;
          const active = document.activeElement;
          if (active && el.contains(active) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName)) {
            return;
          }
          const fields = getContainerFocusableFields(el).filter((f) => !f.closest('[data-ssm-skip-autofocus="1"]'));
          if (fields.length > 0) {
            fields[0].focus();
            if (fields[0].tagName === 'INPUT' && typeof fields[0].select === 'function') {
              try { fields[0].select(); } catch (_) {}
            }
          }
        }, 80);
      }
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
        handleClose();
      }
    }
  };
}
