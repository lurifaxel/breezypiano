export const splitSpeechSentences = (text: string) => {
  const sentences: string[] = [];
  let remainder = text.trimStart();
  const sentencePattern = /^((?:.|\n)*?[.!?](?:["'”’)]*)?)(?:\s+|$)/;
  while (true) {
    const match = sentencePattern.exec(remainder);
    if (!match) break;
    sentences.push(match[1].trim());
    remainder = remainder.slice(match[0].length).trimStart();
  }
  return { sentences, remainder };
};

export const speechText = (text: string) => text
  .replace(/```[\s\S]*?```/g, ' ')
  .replace(/`([^`]+)`/g, '$1')
  .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/[*_>#~-]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();
