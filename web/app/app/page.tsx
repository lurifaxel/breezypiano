import { ChordExplorer } from '@/components/chord-explorer';

type AppProps = {
  searchParams: Promise<{
    chord?: string;
    demo?: string;
    auth?: string;
  }>;
};

export default async function App({ searchParams }: AppProps) {
  const params = await searchParams;
  return (
    <ChordExplorer
      initialChord={params.chord ?? 'C'}
      initialDemoMode={params.demo === '1'}
      initialAuthOpen={params.auth === '1'}
    />
  );
}
