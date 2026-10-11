export const isInteractiveShortcutTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement && Boolean(target.closest('button, a[href], input, textarea, select, [contenteditable="true"], [role="button"], [role="menu"], [role="menuitem"]'));

export const shouldClearChordOnEscape = (target: EventTarget | null) =>
  !(target instanceof HTMLElement && (target.closest('[data-slot="dialog-content"]') || isInteractiveShortcutTarget(target)));
