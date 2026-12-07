import Link from 'next/link';
import type { ReactNode } from 'react';
import { BreezyPianoLogo } from './sidebar-brand';
import './marketing-page.css';

export function PolicyPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="marketing-page policy-page">
      <header className="marketing-header marketing-wrap">
        <Link href="/" className="marketing-brand" aria-label="Breezy Piano home">
          <BreezyPianoLogo />
          Breezy Piano<span className="marketing-brand-dot">.</span>
        </Link>
        <nav aria-label="Policy navigation">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
      </header>
      <article className="policy-copy">
        <Link className="policy-back" href="/">Breezy Piano</Link>
        <h1>{title}</h1>
        <p className="policy-updated">Last updated October 23, 2026</p>
        {children}
        <p className="policy-contact"><strong>Contact:</strong> [Replace with the operator’s legal name and public contact email before publishing.]</p>
      </article>
      <footer className="marketing-footer marketing-wrap">
        <Link href="/" className="marketing-brand">Breezy Piano.</Link>
        <nav aria-label="Legal links"><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link></nav>
        <span>© {new Date().getFullYear()} Breezy Piano</span>
      </footer>
    </main>
  );
}
