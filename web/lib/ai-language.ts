const englishWords = /\b(?:a|and|create|for|from|me|please|the|this|with|you)\b/gi;

export const inferResponseLanguage = (text: string) => {
  const matches = text.match(englishWords);
  return matches && matches.length >= 2 ? 'English' : undefined;
};
