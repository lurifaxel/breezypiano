import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { ChordExplorer } from '@/components/chord-explorer';
import LandingPage, { landingMetadata } from './landing/page';

const appHosts = new Set(['app.breezypiano.com', 'localhost', '127.0.0.1']);

function requestHost(host: string | null) {
  return host?.split(':')[0].toLowerCase() ?? '';
}

export async function generateMetadata(): Promise<Metadata> {
  const host = requestHost((await headers()).get('host'));
  return appHosts.has(host)
    ? { title: 'Breezy Piano Chord Explorer', description: 'Recognize piano chords from a camera and learn chord shapes.' }
    : landingMetadata;
}

type HomeProps = {
  searchParams: Promise<{
    chord?: string;
    demo?: string;
    auth?: string;
  }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const host = requestHost((await headers()).get('host'));
  if (!appHosts.has(host)) return <LandingPage />;

  const params = await searchParams;
  return (
    <ChordExplorer
      initialChord={params.chord ?? 'C'}
      initialDemoMode={params.demo === '1'}
      initialAuthOpen={params.auth === '1'}
    />
  );
}
