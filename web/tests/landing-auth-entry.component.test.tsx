import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import LandingPage from '../app/landing/page';
import { landingAppHref } from '../lib/landing-links';

afterEach(() => cleanup());

describe('LANDING-016: marketing app entries', () => {
  it('labels every app entry Get started and opens the sign-in dialog on this host', () => {
    render(<LandingPage />);
    const links = screen.getAllByRole('link', { name: /get started/i });
    expect(links.length).toBeGreaterThanOrEqual(3);
    expect(
      links.every((link) => link.getAttribute('href') === '/app?auth=1'),
    ).toBe(true);
  });

  it('uses the production app domain only in the production deployment environment', () => {
    expect(landingAppHref('production', 'production')).toBe(
      'https://app.breezypiano.com/?auth=1',
    );
    expect(landingAppHref('preview', 'production')).toBe('/app?auth=1');
    expect(landingAppHref(undefined, 'development')).toBe('/app?auth=1');
  });
});

describe('LANDING-017: marketing redesign', () => {
  it('connects practice navigation to a named section and describes the chord illustration', () => {
    render(<LandingPage />);
    expect(
      screen.getByRole('link', { name: 'The practice' }).getAttribute('href'),
    ).toBe('#practice');
    expect(document.getElementById('practice')).not.toBeNull();
    expect(
      screen.getByRole('img', { name: /C major chord.*C, E, and G/i }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'See plans' }).getAttribute('href'),
    ).toBe('#plans');
    expect(screen.getByRole('heading', { name: 'Gratis' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Pianista' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Virtuoso' })).toBeTruthy();
  });
});

describe('Marketing positioning', () => {
  it('LANDING-018: pairs the headline with an example coach exchange and a concrete action at the keys', () => {
    render(<LandingPage />);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Explore piano chords with a coach in your corner.',
      }),
    ).toBeTruthy();
    const example = screen.getByRole('region', { name: 'Example coach chat' });
    expect(example.textContent).toContain('How do I play a C major chord?');
    expect(example.textContent).toContain('Try playing C, E, and G together');
    expect(example.querySelector('[role="img"]')).toBeTruthy();
  });

  it('LANDING-019: explains AI access next to the primary app entry', () => {
    render(<LandingPage />);
    const hero = screen.getByRole('region', { name: /explore piano chords/i });
    expect(hero.textContent).toContain(
      'AI chat needs your own OpenAI API key or an eligible signed-in account',
    );
    expect(
      screen.getByRole('link', { name: 'AI chat access' }).getAttribute('href'),
    ).toBe('#plans');
  });
});
