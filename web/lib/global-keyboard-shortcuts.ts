export const isInteractiveShortcutTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement && Boolean(target.closest('button, a[href], input, textarea, select, [contenteditable="true"], [role="button"], [role="menuitem"]'));
