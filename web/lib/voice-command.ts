import type { AiAction } from './ai-actions.ts';

export type VoiceDecision = 'action' | 'draft' | 'reply' | 'discarded_noise' | 'no_response' | 'failed';

export const dispatchAiCoachAction = (
  action: AiAction,
  voiceRouting: boolean,
  applyCoachAction: (action: AiAction) => unknown,
  applyAppAction: (action: AiAction) => unknown,
) => voiceRouting || action.type === 'manage_chat' || action.type === 'interact_with_dialog'
  ? applyCoachAction(action)
  : applyAppAction(action);

export const voiceDecisionMetric = (startedAt: number, completedAt: number, decision: VoiceDecision) => ({
  decision,
  decisionLatencyMs: Math.max(0, Math.round(completedAt - startedAt)),
});

export const voiceRoutingTrace = (input: {
  requestId: string;
  transcript: string;
  decisionLatencyMs: number;
  decision: VoiceDecision;
  action?: AiAction;
}) => ({ ...input, ...(input.action ? { action: voiceActionForLocalTrace(input.action) } : {}) });

export const voiceActionForLocalTrace = (action: AiAction): AiAction =>
  action.type === 'interact_with_dialog' && action.operation === 'fill'
    && /\b(password|passcode|api[\s_-]*key|access[\s_-]*key|token|secret|credential)\b/i.test(action.label)
    ? { ...action, value: '[redacted]' }
    : action;

export const voiceCommandSucceeded = (result: unknown) =>
  !result || typeof result !== 'object' || !('ok' in result) || result.ok === true;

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
  if (action.operation === 'select') {
    const select = (Array.from(dialog.querySelectorAll('select')) as HTMLSelectElement[]).find((element) => matchesLabel(element as unknown as HTMLElement, action.label));
    if (!select || action.value === undefined) return false;
    const option = [...select.options].find((candidate) => candidate.value === action.value || candidate.textContent?.trim().toLocaleLowerCase() === action.value!.trim().toLocaleLowerCase());
    const view = select.ownerDocument.defaultView;
    if (!option || !view) return false;
    Object.getOwnPropertyDescriptor(view.HTMLSelectElement.prototype, 'value')?.set?.call(select, option.value);
    select.dispatchEvent(new view.Event('input', { bubbles: true }));
    select.dispatchEvent(new view.Event('change', { bubbles: true }));
    return true;
  }
  const candidates = [...dialog.querySelectorAll<HTMLElement>('button,[role="button"],[role="option"],input[type="submit"]')];
  const target = candidates.find((element) => matchesLabel(element, action.label));
  if (!target) return false;
  target.click();
  return true;
};
