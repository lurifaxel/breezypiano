import { ChordExplorer } from '@/components/chord-explorer';

type HomeProps = {
  searchParams: Promise<{
    chord?: string;
    demo?: string;
  }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  return (
    <ChordExplorer
      initialChord={params.chord ?? 'C'}
      initialDemoMode={params.demo === '1'}
    />
  );
}
