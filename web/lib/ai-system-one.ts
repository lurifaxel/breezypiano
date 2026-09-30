import type { AiAction } from './ai-actions.ts';

type RoutingChoice = { id: string; action: AiAction; description: string };
type VoiceExample = { index: number; label: string };
type CleanContext = { activeView: string; activeDialog?: { controls: Array<{ role: string; label: string }> }; voiceExamples: VoiceExample[] };
export type SystemOneResponse = {
  answers?: {
    command_intent?: { type?: string; noul?: number };
    command?: { type?: string; choice?: string; confidence?: number };
  };
  usage?: { input_tokens?: number; output_tokens?: number };
};

const chatCommands = [
  ['chat_open', 'Open the AI chat', { type: 'manage_chat', command: 'open' }],
  ['chat_close', 'Close the AI chat', { type: 'manage_chat', command: 'close' }],
  ['chat_top', 'Scroll the chat to the top', { type: 'manage_chat', command: 'top' }],
  ['chat_up', 'Scroll the chat up one page', { type: 'manage_chat', command: 'up' }],
  ['chat_down', 'Scroll the chat down one page', { type: 'manage_chat', command: 'down' }],
  ['chat_bottom', 'Scroll the chat to the bottom', { type: 'manage_chat', command: 'bottom' }],
  ['chat_first_example', 'Go to the first example shown by the AI in chat', { type: 'manage_chat', command: 'first-example' }],
] as const;

const appViews = [
  ['chord_explorer', 'Open Chord explorer', 'chord-explorer'],
  ['pinned_chords', 'Open Pinned chords', 'pinned'],
  ['songs', 'Open Songs', 'songs'],
  ['song_creation', 'Open song creation', 'songs-create'],
  ['settings', 'Open Settings', 'settings'],
] as const;

const cleanContext = (context: unknown): CleanContext => {
  if (!context || typeof context !== 'object' || Array.isArray(context)) return { activeView: 'unknown', voiceExamples: [] };
  const value = context as Record<string, unknown>;
  const app: CleanContext = {
    activeView: typeof value.activeView === 'string' ? value.activeView.slice(0, 80) : 'unknown',
    voiceExamples: Array.isArray(value.voiceExamples) ? value.voiceExamples.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const example = item as { index?: unknown; label?: unknown };
      return Number.isInteger(example.index) && (example.index as number) >= 0 && typeof example.label === 'string'
        ? [{ index: example.index as number, label: example.label.replace(/[\r\n\t]+/g, ' ').slice(0, 120) }]
        : [];
    }) : [],
  };
  const dialog = value.activeDialog as { controls?: unknown } | null | undefined;
  if (dialog && Array.isArray(dialog.controls)) {
    app.activeDialog = { controls: dialog.controls.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const control = item as { role?: unknown; label?: unknown };
      return typeof control.label === 'string' && typeof control.role === 'string' && control.label.length <= 120
        ? [{ role: control.role.slice(0, 40), label: control.label }]
        : [];
    }).slice(0, 100) };
  }
  return app;
};

export const buildSystemOneRequest = (utterance: string, context: unknown) => {
  const appContext = cleanContext(context);
  const actions: RoutingChoice[] = [
    ...appViews.map(([key, description, view]) => ({ id: `navigate_${key}`, description, action: { type: 'navigate', view } as AiAction })),
    ...chatCommands.map(([id, description, action]) => ({ id, description, action: action as AiAction })),
    ...appContext.voiceExamples.map(({ index, label }) => ({
      id: `chat_example_${index}`,
      description: `Navigate to the AI practice example titled ${label}`,
      action: { type: 'manage_chat', command: 'example', exampleIndex: index } as AiAction,
    })),
  ];
  for (const [index, control] of (appContext.activeDialog?.controls ?? []).entries()) {
    if (control.role === 'input' || control.role === 'textarea' || control.role === 'select') continue;
    const id = `dialog_${index}`;
    actions.push({
      id,
      description: `${control.role === 'option' ? 'Choose' : 'Activate'} the dialog control labelled ${control.label}`,
      action: { type: 'interact_with_dialog', operation: control.role === 'option' ? 'select' : 'activate', label: control.label },
    });
  }
  const criteria = Object.fromEntries([
    ...actions.map(({ id, description }) => [id, description]),
    ['no_app_command', 'Ordinary dictation or a question that may be directed to Breezy Piano; do not discard it as noise.'],
    ['unsupported_app_command', 'The user clearly requests an app command that is not listed.'],
    ['discard_as_noise', 'The transcript meaning clearly shows unrelated background conversation or media, not ordinary dictation or a question to Breezy Piano.'],
  ]);
  const state = { utterance: utterance.slice(0, 2000), app: appContext };
  const body = {
    model: 'jev-latest',
    state,
    questions: {
      command_intent: {
        type: 'noul',
        instructions: 'Is the latest utterance asking Breezy Piano to do an action in the app? Count only explicit actions, not questions, conversation, or ordinary dictated text.',
        criteria: { true: 'A clear request to navigate or operate the app.', false: 'Conversation, a question, or ordinary dictated text.' },
      },
      command: { type: 'choice', instructions: 'Choose the best handling from transcript meaning. Use no_app_command for ordinary dictation or questions possibly directed to Breezy Piano. Use discard_as_noise only for clearly unrelated background conversation or media. Jev receives no audio or speaker identity. Voice examples are literal labels from the current chat.', criteria },
    },
  };
  return { body, actions };
};

export const resolveSystemOneDecision = (response: SystemOneResponse, actions: RoutingChoice[], threshold = 0.85) => {
  const intent = response.answers?.command_intent?.noul;
  const command = response.answers?.command;
  if (typeof intent !== 'number' || command?.type !== 'choice' || typeof command.choice !== 'string' || typeof command.confidence !== 'number') return { kind: 'fallback' as const };
  const confidence = { commandConfidence: intent, actionConfidence: command.confidence };
  if (command.choice === 'discard_as_noise') {
    return intent <= 1 - threshold && command.confidence >= threshold
      ? { kind: 'discard' as const, ...confidence }
      : { kind: 'fallback' as const, ...confidence };
  }
  if (intent < threshold || command.confidence < threshold) return { kind: 'fallback' as const, ...confidence };
  if (command.choice === 'unsupported_app_command') return { kind: 'unsupported' as const, ...confidence };
  const selected = actions.find((action) => action.id === command.choice);
  return selected
    ? { kind: 'action' as const, action: selected.action, ...confidence }
    : { kind: 'fallback' as const, ...confidence };
};
