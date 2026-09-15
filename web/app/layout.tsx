import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  ),
  title: 'Breezy Piano Chord Explorer',
  description: 'Recognize piano chords from a camera and learn chord shapes.',
  icons: { icon: '/favicon.svg' },
  openGraph: {
    title: 'Breezy Piano',
    description: 'Breezy Piano Chord Explorer',
    images: ['/og.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Breezy Piano',
    description: 'Breezy Piano Chord Explorer',
    images: ['/og.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The bootstrap below intentionally adds a localStorage-derived attribute
    // before hydration to prevent sidebar width flashing. Only root attributes
    // differ; React continues to validate the children normally.
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <script
          dangerouslySetInnerHTML={{
            __html: `try { for (const storage of [localStorage, sessionStorage]) { for (let index = storage.length - 1; index >= 0; index -= 1) { const key = storage.key(index); if (!key?.startsWith('pianopal-')) continue; const nextKey = 'breezypiano-' + key.slice('pianopal-'.length); if (storage.getItem(nextKey) === null) storage.setItem(nextKey, storage.getItem(key) ?? ''); } } if (localStorage.getItem('breezypiano-sidebar-collapsed') === 'true') document.documentElement.dataset.breezypianoSidebar = 'collapsed'; } catch {}`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
