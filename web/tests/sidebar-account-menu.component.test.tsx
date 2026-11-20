import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidebarAccountMenu } from '../components/sidebar-account-menu';

afterEach(() => cleanup());

describe('ACCOUNT-061/062: sidebar account actions', () => {
  it('uses the normal selected menu color while open', () => {
    render(<SidebarAccountMenu signedIn={false} email="" plan="Gratis" collapsed={false} onAccountClick={() => {}} onLogin={() => {}} onLogout={() => {}} />);
    expect(screen.getByRole('button', { name: 'Account: Anonymous, Gratis' }).className).toContain('aria-expanded:bg-white/10');
  });

  it('shows the signed-in first name and plan, then opens the account menu', () => {
    const onAccountClick = vi.fn();
    const onLogout = vi.fn();
    render(<SidebarAccountMenu signedIn email="axel.norell@gmail.com" plan="Pianista" collapsed={false} onAccountClick={onAccountClick} onLogin={() => {}} onLogout={onLogout} />);
    fireEvent.click(screen.getByRole('button', { name: /axel.*pianista/i }));
    expect(screen.getByText('A')).toBeTruthy();
    expect(screen.queryByTestId('account-backup-warning-icon')).toBeNull();
    expect(screen.getByText('Axel')).toBeTruthy();
    expect(screen.getByText('axel.norell@gmail.com')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('separator')).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Settings' }));
    expect(onAccountClick).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /account: axel, pianista/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }));
    expect(onLogout).toHaveBeenCalledOnce();
  });

  it('shows anonymous identity and opens a menu without an email when signed out', () => {
    const onLogin = vi.fn();
    render(<SidebarAccountMenu signedIn={false} email="" plan="Gratis" collapsed={false} onAccountClick={() => {}} onLogin={onLogin} onLogout={() => {}} />);
    expect(screen.getByTestId('account-backup-warning-icon')).toBeTruthy();
    expect(screen.getByText('Anonymous')).toBeTruthy();
    expect(screen.getByRole('button', { name: /anonymous, gratis/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /anonymous.*gratis/i }));
    expect(screen.getByRole('button', { name: 'Account: Anonymous, Gratis' }).getAttribute('aria-describedby')).toContain('account-backup-warning-tooltip');
    expect(screen.queryByText(/@/)).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('separator')).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Log in' }));
    expect(onLogin).toHaveBeenCalledOnce();
  });

  it('ACCOUNT-071: exposes the backup warning when the anonymous row receives keyboard focus', async () => {
    render(<SidebarAccountMenu signedIn={false} email="" plan="Gratis" collapsed={false} onAccountClick={() => {}} onLogin={() => {}} onLogout={() => {}} />);
    const trigger = screen.getByRole('button', { name: 'Account: Anonymous, Gratis' });
    trigger.focus();
    expect((await screen.findByRole('tooltip')).textContent).toMatch(/not backed up/i);
    expect(trigger.getAttribute('aria-describedby')).toContain('account-backup-warning');
  });

  it('supports rendering an open menu state for visual stories', () => {
    render(<SidebarAccountMenu signedIn email="axel.norell@gmail.com" name="Axel Norell" plan="Pianista" collapsed={false} defaultOpen onAccountClick={() => {}} onLogin={() => {}} onLogout={() => {}} />);
    expect(screen.getByText('axel.norell@gmail.com')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toBeTruthy();
  });

  it('uses the regular sidebar hover color and balanced bottom spacing', () => {
    render(<SidebarAccountMenu signedIn={false} email="" plan="Gratis" collapsed={false} onAccountClick={() => {}} onLogin={() => {}} onLogout={() => {}} />);
    const wrapper = screen.getByTestId('sidebar-account-menu');
    expect(wrapper.className).toContain('pt-1');
    expect(wrapper.className).toContain('pb-1');
    expect(screen.getByTestId('sidebar-account-trigger').className).toContain('h-11');
    fireEvent.click(screen.getByRole('button', { name: /anonymous, gratis/i }));
    const settings = screen.getByRole('menuitem', { name: 'Settings' });
    expect(settings.className).toContain('focus:bg-white/5');
    expect(settings.querySelector('svg')?.getAttribute('class')).toContain('text-inherit');
  });

  it('ACCOUNT-068: shows a retryable explanation when logout fails', async () => {
    render(<SidebarAccountMenu signedIn email="axel.norell@gmail.com" plan="Pianista" collapsed={false} onAccountClick={() => {}} onLogin={() => {}} onLogout={async () => { throw new Error('network unavailable'); }} />);
    fireEvent.click(screen.getByRole('button', { name: /account: axel, pianista/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/could not log out/i);
  });
});
