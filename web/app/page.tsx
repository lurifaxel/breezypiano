import { PianoStudio } from '@/components/piano-studio';

type HomeProps = {
  searchParams: Promise<{
    chord?: string;
    demo?: string;
  }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  return (
    <PianoStudio
      initialChord={params.chord ?? 'C'}
      initialDemoMode={params.demo === '1'}
    />
  );
}
