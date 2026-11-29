import test from 'node:test';
import assert from 'node:assert/strict';
import { aiTools, createAiStream, createOpenAiStream, aiCoachInstructions, getVoiceRoutingProvider } from '../lib/ai-provider.ts';
import { languageInstructionFor } from '../lib/ai-language.ts';

void test('AI-COACH-029: language guidance preserves short prompts and explicit language requests', () => {
  assert.match(languageInstructionFor('Create song') ?? '', /"Create song"/);
  assert.match(languageInstructionFor('Please reply in Swedish and create this song') ?? '', /"Please reply in Swedish and create this song"/);
  assert.equal(languageInstructionFor(''), undefined);
});

void test('AI-COACH-029: provider includes the latest text language guidance', async () => {
  const originalFetch = globalThis.fetch;
  let requestBody: { input?: Array<{ content?: string }> } = {};
  globalThis.fetch = async (_input, init) => {
    if (typeof init?.body !== 'string') throw new Error('Expected JSON request body.');
    requestBody = JSON.parse(init.body) as typeof requestBody;
    return new Response(null, { status: 200 });
  };
  try {
    await createOpenAiStream({ apiKey: 'test-key', messages: [{ role: 'user', content: 'Please reply in Swedish and create this song' }], latestUserText: 'Please reply in Swedish and create this song' });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.match(requestBody.input?.[0]?.content ?? '', /honor any explicit language request/);
  assert.match(requestBody.input?.[0]?.content ?? '', /Please reply in Swedish/);
});

void test('AI-COACH-004/005: provider instructions describe app capabilities and guidance', () => {
  assert.match(aiCoachInstructions, /Chord explorer/);
  assert.match(aiCoachInstructions, /Songs/);
  assert.match(aiCoachInstructions, /guided practice/i);
  assert.match(aiCoachInstructions, /create and edit songs/);
  assert.match(aiCoachInstructions, /explicit confirmation before deleting/i);
  assert.match(aiCoachInstructions, /steer/i);
  assert.match(aiCoachInstructions, /compact arrangement/i);
  assert.match(aiCoachInstructions, /validated score graph/i);
  assert.match(aiCoachInstructions, /path-specific score error/i);
  assert.match(aiCoachInstructions, /set_repeat_region/i);
  assert.match(aiCoachInstructions, /Never delete duplicate chords/i);
  assert.match(aiCoachInstructions, /timing/i);
  assert.match(aiCoachInstructions, /attached chord charts/i);
  assert.match(aiCoachInstructions, /ask for confirmation/i);
  assert.match(aiCoachInstructions, /show_chord/i);
  assert.match(aiCoachInstructions, /show_sequence/i);
});

void test('AI-COACH-007/030/031/032: song creation defaults to compact sections with explicit overrides', () => {
  assert.match(aiCoachInstructions, /keep section variants when their chord changes differ/i);
  assert.match(aiCoachInstructions, /separate sections even when they have the same progression/i);
  assert.match(aiCoachInstructions, /distinct chord changes/i);
  assert.match(aiCoachInstructions, /full arrangement or exact transcription/i);
  assert.match(aiCoachInstructions, /play each section once/i);
});

void test('AI-COACH-036: creation guidance distinguishes repeated sections from distinct section types', () => {
  assert.match(aiCoachInstructions, /verse 1 and verse 2.*same progression.*one verse/i);
  assert.match(aiCoachInstructions, /verse and chorus.*even when.*same progression/i);
  assert.match(aiCoachInstructions, /C G Am F C G Am F.*C G Am F/i);
});

void test('AI-COACH-033/034/035: grouped creation resolves the group and reports placement accurately', () => {
  assert.match(aiCoachInstructions, /read_app.*groups/i);
  assert.match(aiCoachInstructions, /missing or ambiguous.*before creat/i);
  assert.match(aiCoachInstructions, /groupId/i);
  assert.match(aiCoachInstructions, /placement failure/i);
  const create = aiTools.find((tool) => tool.name === 'create_song');
  assert.match(JSON.stringify(create?.parameters), /groupId/);
});

void test('PIA-30-OVERVIEW-011: voice has a safe action for expanding and collapsing the chord overview', () => {
  const tool = aiTools.find((candidate) => candidate.name === 'set_song_chord_overview');
  assert.ok(tool);
  assert.match(JSON.stringify(tool.parameters), /expanded/);
  assert.match(aiCoachInstructions, /set_song_chord_overview/);
  const editor = aiTools.find((candidate) => candidate.name === 'set_song_key_editor');
  assert.ok(editor);
  assert.match(JSON.stringify(editor.parameters), /open.*fill.*save.*cancel/);
  assert.match(aiCoachInstructions, /set_song_key_editor/);
});

void test('SONG-LAYOUT-029: voice instructions expose the song pane split control', () => {
  const tool = aiTools.find((candidate) => candidate.name === 'set_song_chord_pane_split');
  assert.ok(tool);
  assert.match(JSON.stringify(tool.parameters), /overviewPercent/);
  assert.match(aiCoachInstructions, /set_song_chord_pane_split/);
});

void test('SONG-PLAY-033: voice instructions expose the metronome control', () => {
  assert.ok(aiTools.some((tool) => tool.name === 'set_song_metronome'));
  assert.match(aiCoachInstructions, /set_song_metronome/);
});

void test('AI-ACTIVITY-004: the coach has read-only tools for practice history', () => {
  const readApp = aiTools.find((tool) => tool.name === 'read_app');
  const parameters = readApp?.parameters as unknown as { properties?: Record<string, { enum?: string[] }> } | undefined;
  const queries = parameters?.properties?.query?.enum;
  assert.ok(queries?.includes('activity_summary'), 'AI-ACTIVITY-004: the AI can request activity summaries');
  assert.ok(queries?.includes('activity_events'), 'AI-ACTIVITY-004: the AI can query detailed activity');
  assert.ok(queries?.includes('compare_attempts'), 'AI-ACTIVITY-004: the AI can compare explicit attempts');
});

void test('AI-CHAT-137: show requests use paired inline musical visuals', () => {
  assert.match(aiCoachInstructions, /whenever a user asks to see, hear, demonstrate, or learn how to play a musical example[\s\S]*show_chord[\s\S]*show_sequence/i);
  assert.match(aiCoachInstructions, /each explanation brief and place it beside its matching visual/i);
  assert.match(aiCoachInstructions, /instead of grouping all explanation before all visuals/i);
  assert.match(aiCoachInstructions, /provide bpm for musical tempo/i);
});

void test('SONG-AI-SEQ-001/CHORD-EXPLORER-AI-CHAT-2: coach chooses sequences whenever note order matters', () => {
  assert.match(aiCoachInstructions, /add_sequence/i);
  assert.match(aiCoachInstructions, /use a chord for simultaneous harmony/i);
  assert.match(aiCoachInstructions, /whenever notes need a particular order or meaningful timing.*use add_sequence/i);
  assert.match(aiCoachInstructions, /melodies, runs, riffs, and flourishes/i);
  assert.match(aiTools.find((tool) => tool.name === 'add_sequence')?.description ?? '', /ordered, timed sequence.*preserve.*note order/i);
});

void test('AI-COACH-026/027: provider separates advice from explicitly requested mutations', () => {
  assert.match(aiCoachInstructions, /informational questions/i);
  assert.match(aiCoachInstructions, /do not.*mutation|do not.*action/i);
  assert.match(aiCoachInstructions, /explicit(ly)? confirm|explicit(ly)? request/i);
  assert.match(aiCoachInstructions, /offer to perform|propose/i);
});

void test('AI-COACH-028: provider matches the latest user prompt language', () => {
  assert.match(aiCoachInstructions, /same language.*latest prompt/i);
  assert.match(aiCoachInstructions, /completed actions.*brief confirmation.*same language/i);
});

void test('AI-COACH-023: source-linked song instructions require exact-source verification', () => {
  assert.match(aiCoachInstructions, /exact URL/i);
  assert.match(aiCoachInstructions, /authoritative/i);
  assert.match(aiCoachInstructions, /do not transpose/i);
  assert.match(aiCoachInstructions, /compare the saved/i);
});

void test('AI-CHAT-088: image song requests preserve chords without reproducing lyrics by default', () => {
  assert.match(aiCoachInstructions, /Do not transcribe or reproduce lyrics from an image/i);
  assert.match(aiCoachInstructions, /chords and section structure only by default/i);
  assert.match(aiCoachInstructions, /visible chord spelling and distinct section changes, compacting repetitions/i);
});

void test('AI-CHAT-092: replies match the latest user language', () => {
  assert.match(aiCoachInstructions, /reply in the user's language/i);
});

void test('AI-COACH-024: inaccessible source pages require permission before approximation', () => {
  assert.match(aiCoachInstructions, /do not create or modify/i);
  assert.match(aiCoachInstructions, /ask the user whether to proceed/i);
  assert.match(aiCoachInstructions, /unverified approximation/i);
});

void test('AI-PROVIDER-004: uses the valid Luna model ID with medium reasoning', async () => {
  const originalFetch = globalThis.fetch;
  const originalModel = process.env.OPENAI_MODEL;
  let requestBody: { model?: string; reasoning?: { effort?: string } } = {};
  delete process.env.OPENAI_MODEL;
  globalThis.fetch = async (_input, init) => {
    if (typeof init?.body !== 'string') throw new Error('Expected JSON request body.');
    requestBody = JSON.parse(init.body) as typeof requestBody;
    return new Response(null, { status: 200 });
  };
  try {
    await createOpenAiStream({ apiKey: 'test-key', messages: [], context: {} });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalModel === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = originalModel;
  }
  assert.equal(requestBody.model, 'gpt-6-luna');
  assert.equal(requestBody.reasoning?.effort, 'medium');
});

void test('AI-CHAT-054: show_sequence requires every declared property', () => {
  const tool = aiTools.find((candidate) => candidate.name === 'show_sequence');
  const required = (tool?.parameters as { required?: string[] } | undefined)?.required;
  assert.deepEqual(required, ['name', 'bpm', 'notes', 'description', 'benefit']);
});

void test('AI-MEMORY-021: strict memory tools require every declared property', () => {
  for (const name of ['remember_memory', 'recall_memory']) {
    const tool = aiTools.find((candidate) => candidate.name === name);
    const parameters = tool?.parameters as { properties?: Record<string, unknown>; required?: string[] } | undefined;
    assert.deepEqual(parameters?.required, Object.keys(parameters?.properties ?? {}), `${name} requires every property`);
  }
});

void test('AI-PROVIDER-008: every strict function requires every declared property', () => {
  for (const tool of aiTools) {
    if (tool.strict !== true || !('properties' in tool.parameters)) continue;
    const parameters = tool.parameters as { properties?: Record<string, unknown>; required?: string[] };
    const properties = Object.keys(parameters.properties ?? {});
    if (properties.length) assert.deepEqual(parameters.required, properties, `${tool.name} requires every property`);
  }
});

void test('AI-COACH-010: provider exposes safe settings actions', () => {
  for (const name of ['set_midi_device', 'refresh_midi']) {
    assert.ok(aiTools.some((tool) => tool.name === name), `${name} tool is registered`);
  }
  assert.equal(aiTools.some((tool) => tool.name === 'export_diagnostics'), false);
});

void test('AI-TRANSCRIBE-010/011 and AI-CHAT-139: provider exposes voice routing and UI actions', () => {
  for (const name of ['preserve_dictation', 'manage_chat', 'interact_with_dialog']) {
    assert.ok(aiTools.some((tool) => tool.name === name), `${name} tool is registered`);
  }
  assert.match(aiCoachInstructions, /voiceCommandRouting/i);
  assert.match(aiCoachInstructions, /voice command turns do not/i);
  assert.match(aiCoachInstructions, /interact_with_dialog/i);
  const chatTool = aiTools.find((tool) => tool.name === 'manage_chat');
  const properties = chatTool?.parameters as { properties?: { command?: { enum?: string[] } } };
  assert.deepEqual(properties.properties?.command?.enum, ['open', 'close', 'top', 'up', 'down', 'bottom', 'first-example', 'example']);
  assert.match(chatTool?.description ?? '', /top.*up.*down.*bottom/i);
});

void test('AI-TRANSCRIBE-013: voice routing provider is environment-selectable and defaults to OpenAI', (t) => {
  const original = process.env.VOICE_ROUTING_PROVIDER;
  t.after(() => { if (original === undefined) delete process.env.VOICE_ROUTING_PROVIDER; else process.env.VOICE_ROUTING_PROVIDER = original; });
  delete process.env.VOICE_ROUTING_PROVIDER;
  assert.equal(getVoiceRoutingProvider(), 'openai');
  process.env.VOICE_ROUTING_PROVIDER = 'jev';
  assert.equal(getVoiceRoutingProvider(), 'jev');
  process.env.VOICE_ROUTING_PROVIDER = 'unknown';
  assert.equal(getVoiceRoutingProvider(), 'openai');
});

void test('AI-COACH-REPORT-001: provider offers a categorical capability-gap reporting tool', () => {
  const tool = aiTools.find((candidate) => candidate.name === 'report_capability_gap');
  assert.ok(tool);
  const parameters = tool?.parameters as unknown as { properties?: Record<string, { enum?: string[] }>; required?: string[] };
  assert.deepEqual(parameters.required, ['issueKind', 'area']);
  assert.deepEqual(parameters.required?.map((key) => parameters.properties?.[key]?.enum?.length), [4, 7]);
  assert.match(aiCoachInstructions, /report_capability_gap/);
  assert.match(aiCoachInstructions, /include user wording or identifying content/i);
});

void test('AI-PROVIDER-011/012: Jev routes a confident app command and records usage metadata', async (t) => {
  const original = { provider: process.env.VOICE_ROUTING_PROVIDER, key: process.env.TYPESAFE_API_KEY };
  process.env.VOICE_ROUTING_PROVIDER = 'jev';
  process.env.TYPESAFE_API_KEY = 'typesafe-test-key';
  t.after(() => {
    for (const [key, value] of Object.entries({ VOICE_ROUTING_PROVIDER: original.provider, TYPESAFE_API_KEY: original.key })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  let body = '';
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    assert.match(url, /api\.typesafe\.ai\/v1\/systemone/);
    body = typeof init?.body === 'string' ? init.body : '';
    return Response.json({ answers: {
      command_intent: { type: 'noul', noul: 0.98 },
      command: { type: 'choice', choice: 'navigate_settings', confidence: 0.94 },
    }, usage: { input_tokens: 100, output_tokens: 20 } });
  });
  const response = await createAiStream({ apiKey: 'openai-fallback-key', latestUserText: 'open settings', context: { voiceCommandRouting: true, activeView: 'songs' } });
  assert.equal(response.headers.get('x-voice-routing-provider'), 'jev');
  assert.equal(response.headers.get('x-voice-routing-input-tokens'), '100');
  assert.match(await response.text(), /"name":"navigate"/);
  assert.match(body, /"utterance":"open settings"/);
  assert.doesNotMatch(body, /openai-fallback-key/);
});

void test('AI-TRANSCRIBE-014: Jev discards confident background speech without calling OpenAI', async (t) => {
  const original = { provider: process.env.VOICE_ROUTING_PROVIDER, key: process.env.TYPESAFE_API_KEY };
  process.env.VOICE_ROUTING_PROVIDER = 'jev';
  process.env.TYPESAFE_API_KEY = 'typesafe-test-key';
  t.after(() => {
    for (const [key, value] of Object.entries({ VOICE_ROUTING_PROVIDER: original.provider, TYPESAFE_API_KEY: original.key })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls += 1;
    return Response.json({ answers: {
      command_intent: { type: 'noul', noul: 0.03 },
      command: { type: 'choice', choice: 'discard_as_noise', confidence: 0.96 },
    }, usage: { input_tokens: 12, output_tokens: 3 } });
  });
  const response = await createAiStream({ apiKey: 'openai-fallback-key', latestUserText: 'are you ready for dinner?', context: { voiceCommandRouting: true } });
  assert.equal(calls, 1);
  assert.equal(response.headers.get('x-voice-routing-outcome'), 'discarded_noise');
  assert.equal(response.headers.get('x-voice-routing-latency-ms') !== null, true);
  assert.deepEqual(await response.json(), { discardedAsNoise: true });
});

void test('AI-PROVIDER-014: unsupported Jev choice is not reported as a capability gap before OpenAI fallback', async (t) => {
  const original = { provider: process.env.VOICE_ROUTING_PROVIDER, key: process.env.TYPESAFE_API_KEY };
  process.env.VOICE_ROUTING_PROVIDER = 'jev';
  process.env.TYPESAFE_API_KEY = 'typesafe-test-key';
  t.after(() => {
    for (const [key, value] of Object.entries({ VOICE_ROUTING_PROVIDER: original.provider, TYPESAFE_API_KEY: original.key })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    if (url.includes('typesafe.ai')) return Response.json({ answers: {
      command_intent: { type: 'noul', noul: 0.99 },
      command: { type: 'choice', choice: 'unsupported_app_command', confidence: 0.99 },
    } });
    return new Response('data: [DONE]\\n\\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
  });
  const response = await createAiStream({ apiKey: 'openai-test-key', latestUserText: 'pin this chord', context: { voiceCommandRouting: true } });
  assert.equal(response.headers.get('x-voice-routing-outcome'), 'fallback');
  assert.equal(response.headers.get('x-voice-routing-capability-gap'), null);
});

void test('AI-PROVIDER-012/013: transient Jev failures fall back to OpenAI and missing keys fail clearly', async (t) => {
  const original = { provider: process.env.VOICE_ROUTING_PROVIDER, key: process.env.TYPESAFE_API_KEY };
  process.env.VOICE_ROUTING_PROVIDER = 'jev';
  process.env.TYPESAFE_API_KEY = 'typesafe-test-key';
  t.after(() => {
    for (const [key, value] of Object.entries({ VOICE_ROUTING_PROVIDER: original.provider, TYPESAFE_API_KEY: original.key })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    calls += 1;
    const url = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    if (url.includes('typesafe.ai')) return new Response('busy', { status: 529 });
    return new Response('openai stream', { status: 200 });
  });
  const fallback = await createAiStream({ apiKey: 'openai-test-key', latestUserText: 'make it happen', context: { voiceCommandRouting: true } });
  assert.equal(calls, 2);
  assert.equal(fallback.headers.get('x-voice-routing-outcome'), 'fallback');
  assert.equal(fallback.headers.get('x-voice-routing-fallback-reason'), 'provider_error');

  delete process.env.TYPESAFE_API_KEY;
  const missingKey = await createAiStream({ apiKey: 'openai-test-key', latestUserText: 'open settings', context: { voiceCommandRouting: true } });
  assert.equal(missingKey.status, 503);
  assert.match((await missingKey.json() as { error: string }).error, /TYPESAFE_API_KEY/);
});

void test('AI-COACH-REPEAT-001: provider exposes the semantic repeat action', () => {
  const tool = aiTools.find((candidate) => candidate.name === 'set_repeat_region');
  assert.ok(tool);
  assert.match(tool?.description ?? '', /non-destructive/i);
  assert.match(tool?.description ?? '', /deleting duplicate chords/i);
});

void test('AI-CONTEXT-008/009: local tool follow-ups retain instructions and chat context', async () => {
  const originalFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> = {};
  globalThis.fetch = async (_input, init) => {
    if (typeof init?.body !== 'string') throw new Error('Expected JSON request body.');
    requestBody = JSON.parse(init.body) as Record<string, unknown>;
    return new Response(null, { status: 200 });
  };
  try {
    await createOpenAiStream({
      apiKey: 'test-key',
      messages: [{ role: 'user', content: 'Help me practice C.' }],
      context: { activeView: 'chord-explorer' },
      previousResponseId: 'resp_not_stored',
      toolOutputs: [
        { type: 'function_call', call_id: 'call-1', name: 'read_app', arguments: '{"query":"app"}' },
        { type: 'function_call_output', call_id: 'call-1', output: '{"view":"chord-explorer"}' },
      ],
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal('previous_response_id' in requestBody, false);
  assert.deepEqual(requestBody.input, [
    { role: 'developer', content: aiCoachInstructions },
    { role: 'developer', content: 'Current app pulse:\n{"activeView":"chord-explorer"}' },
    { role: 'developer', content: 'The local function calls and outputs below are a completed exchange. Treat their outputs as authoritative. Do not repeat any call already shown. Reply to the user now unless genuinely new information requires a new tool call.' },
    { role: 'user', content: 'Help me practice C.' },
    { type: 'function_call', call_id: 'call-1', name: 'read_app', arguments: '{"query":"app"}' },
    { type: 'function_call_output', call_id: 'call-1', output: '{"view":"chord-explorer"}' },
  ]);
});

void test('AI-CHAT-082: provider sends image inputs with user messages', async () => {
  const originalFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> = {};
  globalThis.fetch = async (_input, init) => {
    if (typeof init?.body !== 'string') throw new Error('Expected JSON request body.');
    requestBody = JSON.parse(init.body) as Record<string, unknown>;
    return new Response(null, { status: 200 });
  };
  try {
    await createOpenAiStream({
      apiKey: 'test-key',
      messages: [{ role: 'user', content: [{ type: 'input_text', text: 'Create a song from this' }, { type: 'input_image', image_url: 'data:image/png;base64,abc' }] }],
      context: {},
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
  const input = requestBody.input as Array<{ role?: string; content?: unknown }>;
  assert.deepEqual(input.at(-1), {
    role: 'user',
    content: [{ type: 'input_text', text: 'Create a song from this' }, { type: 'input_image', image_url: 'data:image/png;base64,abc' }],
  });
});
