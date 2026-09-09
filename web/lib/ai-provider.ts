export type AiProviderRequest = {
  apiKey: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: unknown;
};

const prompt = `You are Pianopal's music coach. Help with chord tutoring, song arrangement, and guided practice. Be concrete and encouraging. Never claim an app change happened unless a confirmed tool result exists.`;

export async function createOpenAiStream({ apiKey, messages, context }: AiProviderRequest) {
  return fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? 'luna',
      reasoning: { effort: 'medium' },
      stream: true,
      store: false,
      tools: [{ type: 'web_search' }],
      input: [
        { role: 'developer', content: prompt },
        { role: 'developer', content: `Current app context:\n${JSON.stringify(context)}` },
        ...messages,
      ],
    }),
  });
}
