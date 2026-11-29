import type { Metadata } from 'next';
import { MarketingPage } from '@/components/marketing-page';
import { landingAppHref } from '@/lib/landing-links';

const title = 'Breezy Piano | Explore piano chords with an AI coach';
const description =
  'Explore piano chords, try song ideas, and ask the Breezy Piano AI coach what to practice next.';

export const landingMetadata: Metadata = {
  title,
  description,
  openGraph: { title, description, images: ['/demo-keyboard.jpg'] },
};

export const metadata = landingMetadata;

export default function LandingPage() {
  return (
    <MarketingPage
      appHref={landingAppHref(process.env.VERCEL_ENV, process.env.NODE_ENV)}
    />
  );
}
