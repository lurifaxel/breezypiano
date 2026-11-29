import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ChordExplorer } from '../components/chord-explorer';
import type { AiAction } from '../lib/ai-actions';

const coach = vi.hoisted(() => ({ onAction: undefined as undefined | ((action: AiAction) => { ok: boolean }) }));
vi.mock('../components/ai-coach', () => ({ AiCoach: (props: { onAction: typeof coach.onAction }) => { coach.onAction = props.onAction; return null; } }));
vi.mock('../lib/supabase', () => ({ getSupabase: () => null }));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  coach.onAction = undefined;
});

it('AI-COACH-033/035: creates a song in the requested group and rejects a missing group', async () => {
  window.localStorage.setItem('breezypiano-song-groups', JSON.stringify([{ id: 'group-1', name: 'Swedish songs', songIds: [] }]));
  render(<ChordExplorer />);
  await waitFor(() => expect(coach.onAction).toBeDefined());
  await waitFor(() => expect(JSON.parse(window.localStorage.getItem('breezypiano-song-groups') ?? '[]')).toHaveLength(1));
  act(() => {
    expect(coach.onAction?.({ type: 'create_song', title: 'Sand', artist: 'Molly Sandén', groupId: 'group-1', sections: [{ name: 'Verse', progression: 'C G' }] }).ok).toBe(true);
  });
  await waitFor(() => {
    const songs = JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]');
    const groups = JSON.parse(window.localStorage.getItem('breezypiano-song-groups') ?? '[]');
    expect(songs).toHaveLength(1);
    expect(groups[0].songIds).toEqual([songs[0].id]);
  });
  expect(screen.getByRole('button', { name: /^Duration for C,/ })).toBeTruthy();
  act(() => {
    expect(coach.onAction?.({ type: 'create_song', title: 'Other', artist: '', groupId: 'missing' }).ok).toBe(false);
  });
  expect(JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]')).toHaveLength(1);
});
