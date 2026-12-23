const FIELD_SELECTOR = [
  'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="file"]):not(:disabled):not([readonly])',
  'select:not(:disabled)',
  'textarea:not(:disabled):not([readonly])',
  'button[data-field-control="true"]:not(:disabled)',
].join(', ');

function getActiveScopeRoot(el: HTMLElement): HTMLElement {
  const modalRoot = el.closest<HTMLElement>('[role="dialog"], [aria-modal="true"], .fixed.inset-0');
  if (modalRoot) return modalRoot;

  const windowRoot = el.closest<HTMLElement>('.fin-window');
  if (windowRoot) return windowRoot;

  const formRoot = el.closest<HTMLElement>('form');
  if (formRoot) return formRoot;

  const mainRoot = el.closest<HTMLElement>('main');
  if (mainRoot) return mainRoot;

  return document.body;
}

function isFocusableField(el: HTMLElement): boolean {
  if (el.dataset.enterIgnore === 'true') return false;
  if (el.closest('.fin-portal-dropdown')) return false;
  if (el.closest('.fin-window-header')) return false;
  if (el.tabIndex === -1) return false;
  if ((el as HTMLInputElement).disabled) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (el.getClientRects().length === 0) return false;

  return true;
}

export function focusSequentialField(el: HTMLElement): void {
  el.focus({ preventScroll: false });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });

  if (
    el instanceof HTMLInputElement &&
    (el.type === 'text' || el.type === 'number' || el.type === 'tel' || el.type === 'search' || el.type === 'email') &&
    el.value.length > 0
  ) {
    try {
      el.select();
    } catch {
      // Ignore selection errors on unsupported input types
    }
  }
}

export function focusNextFieldFrom(currentEl: HTMLElement | null, backward = false): boolean {
  if (!currentEl) return false;

  const scope = getActiveScopeRoot(currentEl);
  const fields = Array.from(scope.querySelectorAll<HTMLElement>(FIELD_SELECTOR)).filter(isFocusableField);
  if (fields.length === 0) return false;

  let idx = fields.indexOf(currentEl);
  if (idx === -1) {
    const fallbackControl = currentEl.closest<HTMLElement>('button[data-field-control="true"]');
    if (fallbackControl) {
      idx = fields.indexOf(fallbackControl);
    }
  }

  if (backward) {
    if (idx > 0) {
      focusSequentialField(fields[idx - 1]);
      return true;
    }
    return false;
  }

  if (idx >= 0 && idx < fields.length - 1) {
    focusSequentialField(fields[idx + 1]);
    return true;
  }

  if (idx === fields.length - 1) {
    const submitBtn = Array.from(
      scope.querySelectorAll<HTMLButtonElement>(
        'button[type="submit"]:not(:disabled), button[data-enter-submit="true"]:not(:disabled)'
      )
    ).find((btn) => btn.getClientRects().length > 0 && btn.tabIndex !== -1);

    if (submitBtn) {
      submitBtn.focus({ preventScroll: false });
      submitBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return true;
    }

    focusSequentialField(fields[0]);
    return true;
  }

  return false;
}

declare global {
  interface Window {
    __sequentialEnterNavCleanup?: () => void;
    __sequentialEnterNavRefs?: number;
  }
}

export function installSequentialEnterNavigation(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  window.__sequentialEnterNavRefs = (window.__sequentialEnterNavRefs || 0) + 1;

  if (!window.__sequentialEnterNavCleanup) {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.isComposing) return;

      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.dataset.enterIgnore === 'true') return;
      if (target.closest('.fin-portal-dropdown')) return;
      if (target.isContentEditable) return;

      if (target.tagName === 'TEXTAREA') {
        if (e.shiftKey || target.dataset.enterMultiline === 'true') return;
      }

      if (target.tagName === 'BUTTON' && target.dataset.fieldControl !== 'true') {
        return;
      }

      if (!target.matches(FIELD_SELECTOR)) return;

      const moved = focusNextFieldFrom(target, e.shiftKey);
      if (moved) {
        e.preventDefault();
      }
    };

    document.addEventListener('keydown', handleKeyDown, false);
    window.__sequentialEnterNavCleanup = () => {
      document.removeEventListener('keydown', handleKeyDown, false);
      window.__sequentialEnterNavCleanup = undefined;
    };
  }

  return () => {
    window.__sequentialEnterNavRefs = Math.max(0, (window.__sequentialEnterNavRefs || 1) - 1);
    if (window.__sequentialEnterNavRefs === 0 && window.__sequentialEnterNavCleanup) {
      window.__sequentialEnterNavCleanup();
    }
  };
}
