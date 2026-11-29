/**
 * Shared backdrop props for modals & drawers so clicking outside closes them
 * cleanly without accidentally closing while text-selecting inside an input.
 */
export function backdropCloseProps(onClose) {
  return {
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
