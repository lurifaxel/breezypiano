export const languageInstructionFor = (latestUserText?: string) => latestUserText?.trim()
  ? `Language guidance: Match the language of the user's latest text prompt, and honor any explicit language request in it. Ignore language cues from image contents, song titles, artist names, or metadata. Latest user text, as JSON: ${JSON.stringify(latestUserText.trim())}`
  : undefined;
