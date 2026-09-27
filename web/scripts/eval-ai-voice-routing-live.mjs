import { buildSystemOneRequest, resolveSystemOneDecision } from '../lib/ai-system-one.ts';

const cases = [
  ['open Settings', 'navigate_settings'],
  ['go to chord explorer', 'navigate_chord_explorer'],
  ['show my pinned chords', 'navigate_pinned_chords'],
  ['open songs', 'navigate_songs'],
  ['create a song', 'navigate_song_creation'],
  ['open the chat', 'chat_open'],
  ['close the chat', 'chat_close'],
  ['go to the bottom of the chat', 'chat_bottom'],
  ['go to the first example the AI showed', 'chat_first_example'],
  ['what can you help me with?', 'no_app_command'],
  ['are you ready for dinner?', 'discard_as_noise', 'no_app_command'],
  ['open the practice list', 'unsupported_app_command'],
];
const provider = process.env.VOICE_ROUTING_PROVIDER === 'jev' ? 'jev' : 'openai';
const openAiKey = process.env.OPENAI_API_KEY?.trim();
const jevKey = process.env.TYPESAFE_API_KEY?.trim();
if (provider === 'jev' && !jevKey) throw new Error('AI-EVAL-VOICE-001: set TYPESAFE_API_KEY to run the Jev routing eval.');
if (!openAiKey) throw new Error('AI-EVAL-VOICE-001: set OPENAI_API_KEY for the OpenAI baseline and Jev fallback.');

const requestOpenAi = async (utterance, choices) => {
  const ids = [...choices.map(({ id }) => id), 'unsupported_app_command', 'no_app_command'];
  const descriptions = Object.fromEntries(choices.map(({ id, description }) => [id, description]));
  descriptions.unsupported_app_command = 'A clear app action not supported by the available commands.';
  descriptions.no_app_command = 'Conversation, a question, or ordinary dictated text.';
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { authorization: `Bearer ${openAiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? 'gpt-5.6-luna',
      reasoning: { effort: 'medium' },
      store: false,
      input: [
        { role: 'developer', content: 'Route a single dictated Breezy Piano utterance to the best app command. Classify questions and ordinary speech as no_app_command. Choose unsupported_app_command for clear app actions not listed. Do not infer a command from a question.' },
        { role: 'user', content: utterance },
      ],
      tools: [{
        type: 'function', name: 'route_voice_command', description: 'Choose whether and which supported app command matches the utterance.',
        parameters: { type: 'object', properties: { command: { type: 'string', enum: ids } }, required: ['command'], additionalProperties: false }, strict: true,
      }],
      tool_choice: { type: 'function', name: 'route_voice_command' },
      parallel_tool_calls: false,
    }),
  });
  if (!response.ok) throw new Error(`AI-EVAL-VOICE-002: OpenAI returned HTTP ${response.status}.`);
  const result = await response.json();
  const call = result.output?.find((item) => item.type === 'function_call' && item.name === 'route_voice_command');
  return { decision: JSON.parse(call?.arguments ?? '{}').command ?? 'no_app_command', usage: result.usage };
};

const requestJev = async (utterance) => {
  const built = buildSystemOneRequest(utterance, { activeView: 'songs' });
  const response = await fetch('https://api.typesafe.ai/v1/systemone', {
    method: 'POST', headers: { authorization: `Bearer ${jevKey}`, 'content-type': 'application/json' },
    body: JSON.stringify(built.body),
  });
  if (!response.ok) throw new Error(`AI-EVAL-VOICE-003: Jev returned HTTP ${response.status}.`);
  const result = await response.json();
  const resolved = resolveSystemOneDecision(result, built.actions);
  return {
    decision: resolved.kind === 'action'
      ? built.actions.find(({ action }) => JSON.stringify(action) === JSON.stringify(resolved.action))?.id ?? 'no_app_command'
      : resolved.kind === 'unsupported' ? 'unsupported_app_command' : resolved.kind === 'discard' ? 'discard_as_noise' : 'no_app_command',
    usage: result.usage,
    fallback: resolved.kind !== 'action' && resolved.kind !== 'discard',
    confidence: typeof resolved.commandConfidence === 'number' && typeof resolved.actionConfidence === 'number'
      ? { commandIntent: resolved.commandConfidence, action: resolved.actionConfidence }
      : null,
  };
};

const prices = {
  jev: { input: Number(process.env.TYPESAFE_INPUT_USD_PER_MILLION ?? 0.042), output: 0 },
  openai: { input: Number(process.env.OPENAI_INPUT_USD_PER_MILLION ?? 0.2), output: Number(process.env.OPENAI_OUTPUT_USD_PER_MILLION ?? 1.2) },
};
const samples = [];
for (const [utterance, jevExpected, openAiExpected = jevExpected] of cases) {
  const expected = provider === 'jev' ? jevExpected : openAiExpected;
  const start = performance.now();
  const choices = buildSystemOneRequest(utterance, { activeView: 'songs' }).actions;
  const jevResult = provider === 'jev' ? await requestJev(utterance) : null;
  const openAiResult = provider === 'openai' || jevResult?.fallback ? await requestOpenAi(utterance, choices) : null;
  const result = openAiResult ?? jevResult;
  const jevInputTokens = jevResult?.usage?.input_tokens ?? 0;
  const jevOutputTokens = jevResult?.usage?.output_tokens ?? 0;
  const openAiInputTokens = openAiResult?.usage?.input_tokens ?? 0;
  const openAiOutputTokens = openAiResult?.usage?.output_tokens ?? 0;
  const inputTokens = jevInputTokens + openAiInputTokens;
  const outputTokens = jevOutputTokens + openAiOutputTokens;
  const estimatedCostUsd = jevInputTokens * prices.jev.input / 1_000_000
    + openAiInputTokens * prices.openai.input / 1_000_000
    + openAiOutputTokens * prices.openai.output / 1_000_000;
  samples.push({
    expected,
    actual: result?.decision ?? 'no_app_command',
    correct: expected === result?.decision,
    fallbackToOpenAi: Boolean(jevResult?.fallback),
    jevConfidence: jevResult?.confidence ?? null,
    latencyMs: Math.round(performance.now() - start),
    inputTokens,
    outputTokens,
    estimatedCostUsd,
  });
}
const sortedLatencies = samples.map(({ latencyMs }) => latencyMs).sort((a, b) => a - b);
console.log(JSON.stringify({
  provider,
  model: provider === 'jev' ? 'jev-latest' : process.env.OPENAI_MODEL ?? 'gpt-5.6-luna',
  threshold: provider === 'jev' ? 0.85 : null,
  pricingUsdPerMillionTokens: prices,
  cases: samples,
  summary: {
    accuracy: samples.filter(({ correct }) => correct).length / samples.length,
    medianLatencyMs: sortedLatencies[Math.floor(sortedLatencies.length / 2)],
    inputTokens: samples.reduce((sum, sample) => sum + (sample.inputTokens ?? 0), 0),
    outputTokens: samples.reduce((sum, sample) => sum + (sample.outputTokens ?? 0), 0),
    estimatedCostUsd: samples.reduce((sum, sample) => sum + (sample.estimatedCostUsd ?? 0), 0),
    openAiFallbackCount: samples.filter(({ fallbackToOpenAi }) => fallbackToOpenAi).length,
  },
}, null, 2));
