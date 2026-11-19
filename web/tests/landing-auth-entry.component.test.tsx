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

  it('AI-CREDIT-002: explains that free accounts receive managed AI usage credits', () => {
    render(<LandingPage />);
    expect(screen.getByText('Free accounts get 100 managed AI usage credits each month')).toBeTruthy();
    expect(screen.getByText('The same managed AI credits are available across every signed-in tier')).toBeTruthy();
    expect(screen.queryByText('No managed AI credits included')).toBeNull();
    expect(screen.queryByText('Managed voice and realtime AI are not included')).toBeNull();
  });
});
