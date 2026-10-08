import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import LandingPage from '../app/landing/page';

afterEach(() => cleanup());

describe('LANDING-016: marketing app entries', () => {
  it('labels every app entry Try the app and opens the sign-in dialog', () => {
    render(<LandingPage />);
    const links = screen.getAllByRole('link', { name: /try the app/i });
    expect(links.length).toBeGreaterThanOrEqual(3);
    expect(links.every((link) => link.getAttribute('href') === 'https://app.breezypiano.com/?auth=1')).toBe(true);
  });
});
