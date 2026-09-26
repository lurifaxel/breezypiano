import type { AiAction } from './ai-actions.ts';

export type VoiceDecision = 'action' | 'draft' | 'reply';

export const voiceDecisionMetric = (startedAt: number, completedAt: number, decision: VoiceDecision) => ({
  decision,
  decisionLatencyMs: Math.max(0, Math.round(completedAt - startedAt)),
});

export const activeVoiceDialog = (document: Document) => {
  const dialogs = [...document.querySelectorAll<HTMLElement>('[role="dialog"], dialog[open]')];
  return dialogs.findLast((dialog) => !dialog.hidden && dialog.getAttribute('aria-hidden') !== 'true') ?? null;
};

const labelFor = (element: HTMLElement) => {
  const labelledBy = element.getAttribute('aria-labelledby')?.split(/\s+/).map((id) => element.ownerDocument.getElementById(id)?.textContent).filter(Boolean).join(' ');
  const label = element.getAttribute('aria-label')
    || labelledBy
    || (element.id ? [...element.ownerDocument.querySelectorAll<HTMLLabelElement>('label')].find((candidate) => candidate.htmlFor === element.id)?.textContent : '')
    || element.getAttribute('placeholder')
    || element.textContent
    || element.getAttribute('title')
    || '';
  return label.trim().replace(/\s+/g, ' ');
};

export const voiceDialogContext = (document: Document) => {
  const dialog = activeVoiceDialog(document);
  if (!dialog) return null;
  const controls = [...dialog.querySelectorAll<HTMLElement>('button,[role="button"],[role="option"],input,textarea,select')]
    .filter((element) => !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true')
    .map((element) => ({ role: element.getAttribute('role') || element.tagName.toLowerCase(), label: labelFor(element) }))
    .filter((control) => control.label);
  return {
    label: dialog.getAttribute('aria-label') || labelFor(dialog),
    text: (dialog.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 1200),
    controls,
  };
};

const matchesLabel = (element: HTMLElement, requested: string) => labelFor(element).toLocaleLowerCase() === requested.trim().toLocaleLowerCase();

export const performVoiceDialogAction = (document: Document, action: Extract<AiAction, { type: 'interact_with_dialog' }>) => {
  const dialog = activeVoiceDialog(document);
  if (!dialog) return false;
  if (action.operation === 'fill') {
    const input = [...dialog.querySelectorAll<HTMLElement>('input:not([type="hidden"]),textarea,select')].find((element) => matchesLabel(element, action.label));
    if (!input || action.value === undefined) return false;
    const view = input.ownerDocument.defaultView;
    if (!view) return false;
    const prototype = input instanceof view.HTMLTextAreaElement ? view.HTMLTextAreaElement.prototype : input instanceof view.HTMLSelectElement ? view.HTMLSelectElement.prototype : view.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(input, action.value);
    input.dispatchEvent(new view.Event('input', { bubbles: true }));
    input.dispatchEvent(new view.Event('change', { bubbles: true }));
    return true;
  }
  const candidates = [...dialog.querySelectorAll<HTMLElement>('button,[role="button"],[role="option"],input[type="submit"]')];
  const target = candidates.find((element) => matchesLabel(element, action.label));
  if (!target) return false;
  target.click();
  return true;
};
