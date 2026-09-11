export type AiSong = {
  id: string;
  title: string;
  artist: string;
  sections: unknown[];
  [key: string]: unknown;
};

export type AiGuidedResult = {
  songId: string;
  targetChord: string;
  matched: boolean;
  [key: string]: unknown;
};

export type AiAppContext = {
  activeView: string;
  selectedSongId: string | null;
  selectedSong: AiSong | null;
  songs: AiSong[];
  guidedResults: AiGuidedResult[];
  guidedPractice?: { targetChord: string | null; progress: number; total: number };
  privateSettings?: Record<string, unknown>;
  [key: string]: unknown;
};

export type PublicAiContext = {
  activeView: string;
  selectedSongId: string | null;
  selectedSong: AiSong | null;
  guidedResults: AiGuidedResult[];
  guidedPractice?: { targetChord: string | null; progress: number; total: number };
};

export const buildAiContext = (context: AiAppContext): PublicAiContext => ({
  activeView: context.activeView,
  selectedSongId: context.selectedSongId,
  selectedSong: context.selectedSong,
  guidedResults: context.guidedResults.filter((result) => result.songId === context.selectedSongId),
  guidedPractice: context.guidedPractice,
});
