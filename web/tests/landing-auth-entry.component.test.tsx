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
    expect(links.every((link) => link.getAttribute('href') === '/app?auth=1')).toBe(true);
  });

  it('uses the production app domain only in the production deployment environment', () => {
    expect(landingAppHref('production', 'production')).toBe('https://app.breezypiano.com/?auth=1');
    expect(landingAppHref('preview', 'production')).toBe('/app?auth=1');
    expect(landingAppHref(undefined, 'development')).toBe('/app?auth=1');
  });
});
