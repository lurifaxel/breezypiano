import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidebarAccountMenu } from '../components/sidebar-account-menu';

afterEach(() => cleanup());

describe('ACCOUNT-061/062: sidebar account actions', () => {
  it('shows account and plan with an account-settings action', () => {
    const onAccountClick = vi.fn();
    render(<SidebarAccountMenu signedIn email="pianist@example.com" plan="Pianista" collapsed={false} onAccountClick={onAccountClick} onLogin={() => {}} onLogout={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /pianist@example.com.*pianista/i }));
    expect(onAccountClick).toHaveBeenCalledOnce();
    expect(screen.getByText('Pianista')).toBeTruthy();
  });

  it('explains local-only storage and opens login when signed out', () => {
    const onLogin = vi.fn();
    render(<SidebarAccountMenu signedIn={false} email="" plan="Gratis" collapsed={false} onAccountClick={() => {}} onLogin={onLogin} onLogout={() => {}} />);
    expect(screen.getByText(/not signed in/i)).toBeTruthy();
    expect(screen.getByRole('note', { name: /data.*browser.*not backed up/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(onLogin).toHaveBeenCalledOnce();
  });
});
