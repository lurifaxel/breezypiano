import type { Metadata } from 'next';
import { MarketingPage } from '@/components/marketing-page';
import { landingAppHref } from '@/lib/landing-links';

export const landingMetadata: Metadata = {
  title: 'Breezy Piano | Find your way around the piano',
  description:
    'Build a joyful piano practice with chord discovery, songs, and an AI coach.',
  openGraph: {
    title: 'Breezy Piano | Find your way around the piano',
    description: 'A joyful place to explore chords and build a piano practice.',
    images: ['/demo-keyboard.jpg'],
  },
};

export const metadata = landingMetadata;

export default function LandingPage() {
  return (
    <MarketingPage
      appHref={landingAppHref(process.env.VERCEL_ENV, process.env.NODE_ENV)}
    />
  );
}
