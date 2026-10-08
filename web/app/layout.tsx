import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  ),
  title: 'Breezy Piano Chord Explorer',
  description: 'Recognize piano chords from a camera and learn chord shapes.',
  icons: { icon: '/favicon.ico' },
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
      <head>
        <link
          rel="preload"
          href="/fonts/geist-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/geist-mono-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `try { const theme = localStorage.getItem('breezypiano-theme') === 'dark' ? 'dark' : 'light'; document.documentElement.dataset.theme = theme; document.documentElement.classList.toggle('dark', theme === 'dark'); } catch { document.documentElement.dataset.theme = 'light'; }`,
          }}
        />
      </head>
      <body className="antialiased">
        <script
          dangerouslySetInnerHTML={{
            __html: `try { if (localStorage.getItem('breezypiano-sidebar-collapsed') === 'true') document.documentElement.dataset.breezypianoSidebar = 'collapsed'; } catch {}`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
