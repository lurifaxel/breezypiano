import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AiVisualCard,
  AiVisualFeedbackContext,
} from '../components/ai-visual-card';
import { PianoKeyboard } from '../components/piano-keyboard';
import { SongNoteTimeline, SongStaffNotation } from '../components/song-note-timeline';
import { SongPlaybackSettings } from '../components/song-playback-settings';
import { PracticeActivitySetting } from '../components/practice-activity-setting';
import { Button } from '../components/ui/button';
import { SpotifyConnection } from '../components/spotify-connection';
import { SpotifyTrackControls } from '../components/spotify-track-controls';
import { SpotifyTrackMenu } from '../components/spotify-track-menu';
import { VoiceInputButton } from '../components/voice-input-button';
import { AiCoach } from '../components/ai-coach';
import { SettingsDialogFrame, SettingsSidebarButton, SettingsSidebarMenu } from '../components/settings-sidebar-menu';
import { AppearanceSettingsPanel } from '../components/appearance-settings-panel';
import { applyAppearanceTheme, readAppearanceTheme, saveAppearanceTheme } from '../lib/appearance-theme';
import { SidebarBrand } from '../components/sidebar-brand';
import { DiagnosticsSettingsPanel } from '../components/diagnostics-settings-panel';
import { parseNavigationState, serializeNavigationState, shouldShowAccountSettingsPanel, shouldShowNewSongShortcut, shouldCloseSettingsOnEscape } from '../lib/navigation-state';
import { clearBrowserPersistence, readBrowserData, writeBrowserCredentials, writePendingAccountSnapshot, readPendingAccountSnapshot, clearPendingAccountSnapshot } from '../lib/browser-persistence';
import { chatVisualKey, chatVisualState } from '../lib/ai-chat';
import * as chatAttachments from '../lib/ai-attachments';
import { songPlaybackFrameAt } from '../lib/song-playback';
import { buildSongNoteTimeline } from '../lib/song-note-timeline';
import * as songNoteTimelineModule from '../lib/song-note-timeline';
import { normalizeScoreDraft, type ScoreGraphDraft } from '../lib/score-graph';
import { isInteractiveShortcutTarget, shouldClearChordOnEscape } from '../lib/global-keyboard-shortcuts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('SONG-PLAY-024: wait-for-notes setting', () => {
  it('exposes the current mode and keeps the toggle beside Play', () => {
    const onToggle = vi.fn();
    render(<SongPlaybackSettings id="song-bpm-test" bpm={100} onBpmChange={() => {}} canPlay playing={false} onTogglePlay={() => {}} waitForNotes onToggleWaitForNotes={onToggle} metronomeEnabled onToggleMetronome={() => {}} transposeOffset={0} onTranspose={() => {}} />);
    const play = screen.getByRole('button', { name: 'Play song' });
    const wait = screen.getByRole('button', { name: 'Wait for correct notes' });
    expect(play.compareDocumentPosition(wait) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(wait.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(wait);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('SONG-PLAY-031: disables tempo edits during count-in', () => {
    render(<SongPlaybackSettings id="song-bpm-count-in" bpm={100} bpmDisabled onBpmChange={() => {}} canPlay playing onTogglePlay={() => {}} waitForNotes onToggleWaitForNotes={() => {}} metronomeEnabled onToggleMetronome={() => {}} transposeOffset={0} onTranspose={() => {}} />);
    expect(screen.getByRole('spinbutton', { name: 'Song BPM' })).toHaveProperty('disabled', true);
  });
});

describe('SONG-PLAY-032: audible metronome setting', () => {
  it('shows the current state beside wait-for-notes and toggles it', () => {
    const onToggle = vi.fn();
    render(<SongPlaybackSettings id="metronome-test" bpm={100} onBpmChange={() => {}} canPlay playing={false} onTogglePlay={() => {}} waitForNotes onToggleWaitForNotes={() => {}} metronomeEnabled onToggleMetronome={onToggle} transposeOffset={0} onTranspose={() => {}} />);
    const wait = screen.getByRole('button', { name: 'Wait for correct notes' });
    const metronome = screen.getByRole('button', { name: 'Turn metronome off' });
    expect(wait.compareDocumentPosition(metronome) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(metronome.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(metronome);
    expect(onToggle).toHaveBeenCalledOnce();
  });
});

describe('SONG-KEYBOARD-009: microphone timing placement', () => {
  it('keeps the accessible microphone toggle in song playback controls', () => {
    const onToggle = vi.fn();
    render(<SongPlaybackSettings id="song-bpm-microphone" bpm={100} onBpmChange={() => {}} canPlay playing onTogglePlay={() => {}} waitForNotes onToggleWaitForNotes={() => {}} metronomeEnabled onToggleMetronome={() => {}} microphoneTiming onToggleMicrophoneTiming={onToggle} transposeOffset={0} onTranspose={() => {}} />);
    const microphone = screen.getByRole('button', { name: 'Stop microphone timing' });
    expect(microphone.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('Song playback').contains(microphone)).toBe(true);
    fireEvent.click(microphone);
    expect(onToggle).toHaveBeenCalledOnce();
  });
});

describe('SONG-LAYOUT-015: transpose offset tooltip', () => {
  it('describes zero and nonzero semitone offsets', () => {
    const props = { id: 'transpose-tooltip', bpm: 100, onBpmChange: () => {}, canPlay: true, playing: false, onTogglePlay: () => {}, waitForNotes: true, onToggleWaitForNotes: () => {}, metronomeEnabled: true, onToggleMetronome: () => {}, onTranspose: () => {} };
    const { rerender } = render(<SongPlaybackSettings {...props} transposeOffset={0} />);
    const offset = screen.getByLabelText('Transposition 0 semitones');
    expect(offset.getAttribute('title')).toBe('No transposition');

    rerender(<SongPlaybackSettings {...props} transposeOffset={2} />);
    expect(screen.getByLabelText('Transposition +2 semitones').getAttribute('title')).toBe('Transposition: +2 semitones');
    rerender(<SongPlaybackSettings {...props} transposeOffset={-1} />);
    expect(screen.getByLabelText('Transposition -1 semitones').getAttribute('title')).toBe('Transposition: -1 semitones');
    rerender(<SongPlaybackSettings {...props} transposeOffset={13} />);
    expect(screen.getByLabelText('Transposition +13 semitones').getAttribute('title')).toBe('Transposition: +13 semitones (pitch class 1, octave +1)');
  });
});

describe('NAV-12: sidebar Breezy Piano branding', () => {
  it('keeps the round mark on mobile and collapsed headers', () => {
    const { rerender, container } = render(<SidebarBrand collapsed={false} />);
    const logo = container.querySelector('[data-brand-mark]');
    expect(logo?.hasAttribute('data-brand-mark')).toBe(true);
    expect(screen.getByText('Breezy Piano').className).not.toContain('lg:sr-only');

    rerender(<SidebarBrand collapsed />);
    expect(container.querySelector('[data-brand-mark]')?.hasAttribute('data-brand-mark')).toBe(true);
    expect(container.querySelector('[data-brand-mark]')?.className).toContain('size-9');
    expect(container.querySelector('[data-brand-mark]')?.className).toContain('lg:size-8');
    expect(screen.getByText('Breezy Piano').className).toContain('lg:sr-only');
  });
});

describe('PIA-33-APPEARANCE-002: appearance settings', () => {
  it('offers an Appearance category and an accessible dark-mode toggle', () => {
    const onSelect = vi.fn();
    render(<SettingsSidebarMenu section="appearance" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Appearance' }));
    expect(onSelect).toHaveBeenCalledWith('appearance');

    const { container } = render(<AppearanceSettingsPanel darkMode={false} onDarkModeChange={vi.fn()} />);
    expect(screen.getByRole('switch', { name: 'Dark mode' }).getAttribute('aria-checked')).toBe('false');
    expect(container.querySelector('[data-slot="card"]')).toBeNull();
  });

  it('updates the selected appearance immediately', () => {
    const onDarkModeChange = vi.fn();
    render(<AppearanceSettingsPanel darkMode={false} onDarkModeChange={onDarkModeChange} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Dark mode' }));
    expect(onDarkModeChange).toHaveBeenCalledWith(true, expect.anything());
  });

  it('PIA-33-APPEARANCE-001/003: defaults to light and restores device-local choices', () => {
    window.localStorage.removeItem('breezypiano-theme');
    expect(readAppearanceTheme(window.localStorage)).toBe('light');
    saveAppearanceTheme(window.localStorage, 'dark');
    expect(readAppearanceTheme(window.localStorage)).toBe('dark');
    applyAppearanceTheme(document, 'dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    saveAppearanceTheme(window.localStorage, 'light');
    applyAppearanceTheme(document, 'light');
    expect(readAppearanceTheme(window.localStorage)).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});

describe('PIA-33-APPEARANCE-005: theme palette tokens', () => {
  it('defines compatibility colors per theme and consumes them in shared app-shell rules', () => {
    const css = readFileSync(resolve(process.cwd(), 'app/globals.css'), 'utf8');
    const lightTokens = css.match(/html\[data-theme='light'\]\s*\{[\s\S]*?--app-surface-deep:[\s\S]*?\}/)?.[0];
    const darkTokens = css.match(/html\[data-theme='dark'\]\s*\{[\s\S]*?--app-surface-deep:[\s\S]*?\}/)?.[0];

    expect(lightTokens, 'PIA-33-APPEARANCE-005 light token set').toBeTruthy();
    expect(darkTokens, 'PIA-33-APPEARANCE-005 dark token set').toBeTruthy();
    expect(css, 'PIA-33-APPEARANCE-005 shared utility token consumers').toContain('background-color: var(--app-surface-deep)');
    expect(css, 'PIA-33-APPEARANCE-005 avoids theme-specific compatibility utility overrides').not.toContain("html[data-theme='light'] [data-app-shell] [class*=");
  });
});

describe('PIA-33-APPEARANCE-006/007: theme appearance details', () => {
  it('keeps shared corners, theme-specific marks, and readable light-theme piano accents', () => {
    const css = readFileSync(resolve(process.cwd(), 'app/globals.css'), 'utf8');
    const sharedRoot = css.match(/:root\s*\{[^}]*\}/)?.[0] ?? '';

    expect(sharedRoot, 'PIA-33-APPEARANCE-006 shared radius').toContain('--radius: 0.75rem');
    expect(css, 'PIA-33-APPEARANCE-006 light brand mark').toContain("data-theme='light'] [data-brand-mark]");
    expect(css, 'PIA-33-APPEARANCE-006 dark brand mark').toContain('breezy-piano-logo-round-gold.svg');
    expect(css, 'PIA-33-APPEARANCE-007 light key highlight').toContain("html[data-theme='light'] [data-app-shell] [data-midi][data-active='true']");
    expect(css, 'PIA-33-APPEARANCE-007 readable duration token').toContain('--app-duration-neutral');
    expect(css, 'NAV-21 avoids hover utility matching').not.toContain("[class*='bg-white/']");
    expect(css, 'PIA-33-APPEARANCE-008 themed hover text').toContain("[class*='hover:text-amber-']");
    expect(css, 'PIA-33-APPEARANCE-008 themed hover surfaces').toContain("[class*='hover:bg-amber-']");
    expect(css, 'PIA-33-APPEARANCE-008 semantic hover colors').toContain('var(--app-accent-amber)');
  });
});

describe('SONG-LAYOUT-036: transpose group', () => {
  it('groups transpose controls with BPM and playback', () => {
    render(<SongPlaybackSettings id="song-bpm-group" bpm={100} onBpmChange={() => {}} canPlay playing={false} onTogglePlay={() => {}} waitForNotes onToggleWaitForNotes={() => {}} metronomeEnabled onToggleMetronome={() => {}} transposeOffset={0} onTranspose={() => {}} songKey="C" />);
    const playback = screen.getByLabelText('Song playback');
    const transpose = screen.getByLabelText('Song transpose');
    expect(playback.contains(transpose)).toBe(true);
    expect(transpose.className).not.toMatch(/rounded|border-white/);
  });
});

describe('AI-CHAT-159: composer textarea surface', () => {
  it('keeps the textarea transparent so its composer surface supplies one shared background', () => {
    render(<AiCoach context={{}} apiKey="" aiVoiceEnabled={false} aiTranscriptionEnabled autoSendEnabled={false} aiRealtimeEnabled={false} midiActive={false} inputNotes={[]} onAction={() => ({ ok: true, summary: '' })} onReadCapability={() => ({})} memories={[]} onMemoriesChange={() => {}} open />);
    const textarea = screen.getByRole('textbox', { name: 'Message AI coach' });
    expect(textarea.className).toContain('!bg-transparent');
    expect(textarea.className).toContain('focus-visible:!bg-transparent');
    expect(textarea.className).toContain('dark:!bg-transparent');
  });
});

describe('AI-VOICE-MIDI-001: MIDI-triggered Coach dictation', () => {
  it('invokes the existing microphone action once without toggling an active recording off', async () => {
    class FakeRecognition {
      continuous = false;
      interimResults = false;
      lang = '';
      onresult = null;
      onend = null;
      start = vi.fn();
      stop = vi.fn();
      static instance: FakeRecognition | null = null;
      constructor() { FakeRecognition.instance = this; }
    }
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: FakeRecognition });
    const props = {
      context: {}, apiKey: '', aiVoiceEnabled: false, aiTranscriptionEnabled: false,
      autoSendEnabled: false, aiRealtimeEnabled: false, midiActive: false,
      inputNotes: [], onAction: () => ({ ok: true as const, summary: '' }),
      onReadCapability: () => ({}), memories: [], onMemoriesChange: () => {},
    };
    const { rerender } = render(<AiCoach {...props} open={false} dictationRequest={0} />);
    rerender(<AiCoach {...props} open dictationRequest={1} />);

    await waitFor(() => expect(FakeRecognition.instance?.start).toHaveBeenCalledOnce());
    expect(screen.getByRole('button', { name: /stop transcription \(listening\)/i })).toBeTruthy();
    rerender(<AiCoach {...props} open dictationRequest={2} />);
    expect(FakeRecognition.instance?.start).toHaveBeenCalledOnce();
    expect(FakeRecognition.instance?.stop).not.toHaveBeenCalled();
  });
});

describe('AI-CHAT-148: busy composer send and stop controls', () => {
  it('queues a submitted draft without stopping the active request and shows Stop after the draft clears', async () => {
    const activeSignals: AbortSignal[] = [];
    let finishFirstRequest: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as { latestUserText?: string } : {};
      if (!body.latestUserText) return Promise.resolve(Response.json({ text: 'Existing chat' }));
      const signal = init?.signal as AbortSignal;
      activeSignals.push(signal);
      if (activeSignals.length === 1) return new Promise<Response>((resolve) => { finishFirstRequest = resolve; });
      return new Promise<Response>((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<AiCoach context={{}} apiKey="test-key" aiVoiceEnabled={false} aiTranscriptionEnabled autoSendEnabled={false} aiRealtimeEnabled={false} midiActive={false} inputNotes={[]} onAction={() => ({ ok: true, summary: '' })} onReadCapability={() => ({})} memories={[]} onMemoriesChange={() => {}} open />);
    await waitFor(() => expect(screen.getByLabelText('AI coach').getAttribute('data-chat-hydrated')).toBe('true'));

    fireEvent.change(screen.getByRole('textbox', { name: 'Message AI coach' }), { target: { value: 'First request' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await screen.findByRole('button', { name: 'Stop AI request' });
    expect(screen.queryByText('Thinking')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start transcription' }).parentElement?.querySelector('output')).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: 'Message AI coach' }), { target: { value: 'Next request' } });
    expect(screen.getByRole('button', { name: 'Send message' })).toHaveProperty('disabled', false);
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('Next request')).toBeTruthy();
    expect(screen.getByText('Queued')).toBeTruthy();
    expect(activeSignals[0]?.aborted).toBe(false);
    expect(screen.getByRole('button', { name: 'Stop AI request' })).toBeTruthy();

    const responseBody = [
      { type: 'response.output_text.delta', delta: 'Done.' },
      { type: 'response.completed', response: { id: 'response-1', output: [{ content: [{ type: 'output_text', text: 'Done.' }] }] } },
    ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n';
    finishFirstRequest?.(new Response(responseBody, { headers: { 'content-type': 'text/event-stream' } }));
    await waitFor(() => expect(activeSignals).toHaveLength(2));
    expect(screen.queryByText('Queued')).toBeNull();
    expect(activeSignals[0]?.aborted).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Stop AI request' }));
    await waitFor(() => expect(activeSignals[1]?.aborted).toBe(true));
  });

  it('AI-CHAT-174: a failed queued turn preserves a newer composer draft and its attachments', async () => {
    vi.spyOn(chatAttachments, 'storeChatAttachment').mockResolvedValue();
    vi.spyOn(chatAttachments, 'readChatAttachment').mockResolvedValue(new Blob(['image'], { type: 'image/png' }));
    const createObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:test-image' });
    let finishFirstRequest: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as { latestUserText?: string } : {};
      if (!body.latestUserText) return Promise.resolve(Response.json({ text: 'Existing chat' }));
      if (body.latestUserText === 'First request') return new Promise<Response>((resolve) => { finishFirstRequest = resolve; });
      return Promise.resolve(Response.json({ error: 'Queued request failed.' }, { status: 500 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const { container } = render(<AiCoach context={{}} apiKey="test-key" aiVoiceEnabled={false} aiTranscriptionEnabled autoSendEnabled={false} aiRealtimeEnabled={false} midiActive={false} inputNotes={[]} onAction={() => ({ ok: true, summary: '' })} onReadCapability={() => ({})} memories={[]} onMemoriesChange={() => {}} open />);
      await waitFor(() => expect(screen.getByLabelText('AI coach').getAttribute('data-chat-hydrated')).toBe('true'));
      const composer = screen.getByRole('textbox', { name: 'Message AI coach' });
      fireEvent.change(composer, { target: { value: 'First request' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
      await screen.findByRole('button', { name: 'Stop AI request' });

      const fileInput = container.querySelector('input[type="file"]');
      fireEvent.change(fileInput!, { target: { files: [new File(['queued'], 'queued.png', { type: 'image/png' })] } });
      await screen.findByText('queued.png');
      fireEvent.change(composer, { target: { value: 'Queued request' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
      fireEvent.change(composer, { target: { value: 'Newer draft' } });
      fireEvent.change(fileInput!, { target: { files: [new File(['newer'], 'newer.png', { type: 'image/png' })] } });
      await screen.findByText('newer.png');

      const responseBody = [
        { type: 'response.output_text.delta', delta: 'Done.' },
        { type: 'response.completed', response: { id: 'response-1', output: [{ content: [{ type: 'output_text', text: 'Done.' }] }] } },
      ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n';
      finishFirstRequest?.(new Response(responseBody, { headers: { 'content-type': 'text/event-stream' } }));
      await waitFor(() => expect(screen.getAllByText('Queued request failed.').length).toBeGreaterThan(0));

      expect((composer as HTMLTextAreaElement).value).toBe('Newer draft');
      expect(screen.getByRole('button', { name: 'Remove newer.png' })).toBeTruthy();
    } finally {
      vi.restoreAllMocks();
      if (createObjectUrl) Object.defineProperty(URL, 'createObjectURL', createObjectUrl);
      else Reflect.deleteProperty(URL, 'createObjectURL');
    }
  });

  it('AI-CHAT-174: switching chats releases attachments held by queued messages', async () => {
    const storedAttachmentIds: string[] = [];
    vi.spyOn(chatAttachments, 'storeChatAttachment').mockImplementation(async (attachment) => { storedAttachmentIds.push(attachment.id); });
    vi.spyOn(chatAttachments, 'readChatAttachment').mockResolvedValue(null);
    const deleteAttachments = vi.spyOn(chatAttachments, 'deleteChatAttachments').mockResolvedValue();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as { latestUserText?: string } : {};
      return body.latestUserText ? new Promise<Response>(() => {}) : Promise.resolve(Response.json({ text: 'Existing chat' }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(<AiCoach context={{}} apiKey="test-key" aiVoiceEnabled={false} aiTranscriptionEnabled autoSendEnabled={false} aiRealtimeEnabled={false} midiActive={false} inputNotes={[]} onAction={() => ({ ok: true, summary: '' })} onReadCapability={() => ({})} memories={[]} onMemoriesChange={() => {}} open />);
    await waitFor(() => expect(screen.getByLabelText('AI coach').getAttribute('data-chat-hydrated')).toBe('true'));
    const composer = screen.getByRole('textbox', { name: 'Message AI coach' });
    fireEvent.change(composer, { target: { value: 'First request' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await screen.findByRole('button', { name: 'Stop AI request' });
    const fileInput = container.querySelector('input[type="file"]');
    fireEvent.change(fileInput!, { target: { files: [new File(['queued'], 'queued.png', { type: 'image/png' })] } });
    await screen.findByText('queued.png');
    expect(storedAttachmentIds).toHaveLength(1);
    fireEvent.change(composer, { target: { value: 'Queued request' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await screen.findByText('Queued');
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));

    await waitFor(() => expect(deleteAttachments).toHaveBeenCalledWith(expect.arrayContaining([storedAttachmentIds[0]])));
  });

  it('AI-CHAT-177: draining a queued turn preserves the failed turn retry and attachment state', async () => {
    const storedAttachmentIds: string[] = [];
    vi.spyOn(chatAttachments, 'storeChatAttachment').mockImplementation(async (attachment) => { storedAttachmentIds.push(attachment.id); });
    vi.spyOn(chatAttachments, 'readChatAttachment').mockResolvedValue(new Blob(['image'], { type: 'image/png' }));
    const deleteAttachments = vi.spyOn(chatAttachments, 'deleteChatAttachments').mockResolvedValue();
    const createObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:test-image' });
    let failFirstRequest: ((response: Response) => void) | undefined;
    const submittedTexts: string[] = [];
    const stream = (id: string, text: string) => new Response([
      { type: 'response.output_text.delta', delta: text },
      { type: 'response.completed', response: { id, output: [{ content: [{ type: 'output_text', text }] }] } },
    ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as { latestUserText?: string } : {};
      if (!body.latestUserText) return Promise.resolve(Response.json({ text: 'Existing chat' }));
      submittedTexts.push(body.latestUserText);
      if (body.latestUserText === 'First request' && submittedTexts.filter((text) => text === 'First request').length === 1)
        return new Promise<Response>((resolve) => { failFirstRequest = resolve; });
      return Promise.resolve(stream(`response-${submittedTexts.length}`, body.latestUserText === 'Queued request' ? 'Queued complete' : 'Retry complete'));
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const { container } = render(<AiCoach context={{}} apiKey="test-key" aiVoiceEnabled={false} aiTranscriptionEnabled autoSendEnabled={false} aiRealtimeEnabled={false} midiActive={false} inputNotes={[]} onAction={() => ({ ok: true, summary: '' })} onReadCapability={() => ({})} memories={[]} onMemoriesChange={() => {}} open />);
      await waitFor(() => expect(screen.getByLabelText('AI coach').getAttribute('data-chat-hydrated')).toBe('true'));
      const fileInput = container.querySelector('input[type="file"]');
      fireEvent.change(fileInput!, { target: { files: [new File(['original'], 'original.png', { type: 'image/png' })] } });
      await screen.findByText('original.png');
      const composer = screen.getByRole('textbox', { name: 'Message AI coach' });
      fireEvent.change(composer, { target: { value: 'First request' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
      await screen.findByRole('button', { name: 'Stop AI request' });
      await waitFor(() => expect(failFirstRequest).toBeTypeOf('function'));
      fireEvent.change(composer, { target: { value: 'Queued request' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
      failFirstRequest?.(Response.json({ error: 'First request failed.' }, { status: 500 }));
      await screen.findByText('Queued complete');
      expect(storedAttachmentIds).toHaveLength(1);
      expect((composer as HTMLTextAreaElement).value.trim()).toBe('First request');

      fireEvent.click(screen.getByRole('button', { name: 'Remove original.png' }));
      expect(deleteAttachments).not.toHaveBeenCalledWith([storedAttachmentIds[0]]);
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
      await screen.findByText('Retry complete');
      expect(submittedTexts).toEqual(['First request', 'Queued request', 'First request']);
      expect(screen.getAllByText('First request')).toHaveLength(1);
      expect(deleteAttachments).toHaveBeenCalledWith([storedAttachmentIds[0]]);
    } finally {
      if (createObjectUrl) Object.defineProperty(URL, 'createObjectURL', createObjectUrl);
      else Reflect.deleteProperty(URL, 'createObjectURL');
    }
  });

  it('AI-CHAT-176: an image-only draft can be queued while the AI is busy', async () => {
    vi.spyOn(chatAttachments, 'storeChatAttachment').mockResolvedValue();
    vi.spyOn(chatAttachments, 'readChatAttachment').mockResolvedValue(null);
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) as { latestUserText?: string } : {};
      return body.latestUserText ? new Promise<Response>(() => {}) : Promise.resolve(Response.json({ text: 'Existing chat' }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(<AiCoach context={{}} apiKey="test-key" aiVoiceEnabled={false} aiTranscriptionEnabled autoSendEnabled={false} aiRealtimeEnabled={false} midiActive={false} inputNotes={[]} onAction={() => ({ ok: true, summary: '' })} onReadCapability={() => ({})} memories={[]} onMemoriesChange={() => {}} open />);
    await waitFor(() => expect(screen.getByLabelText('AI coach').getAttribute('data-chat-hydrated')).toBe('true'));
    const composer = screen.getByRole('textbox', { name: 'Message AI coach' });
    fireEvent.change(composer, { target: { value: 'First request' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await screen.findByRole('button', { name: 'Stop AI request' });

    const fileInput = container.querySelector('input[type="file"]');
    fireEvent.change(fileInput!, { target: { files: [new File(['image'], 'only-image.png', { type: 'image/png' })] } });
    await screen.findByText('only-image.png');
    expect(screen.getByRole('button', { name: 'Send message' }).getAttribute('disabled')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('Queued')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Stop AI request' })).toBeTruthy();
  });
});

describe('SONG-DELETE-003: active voice input uses current confirmation callbacks', () => {
  it('AI-TRANSCRIBE-027: shows the actionable HTTP error for a voice request', async () => {
    class FakeRecognition {
      static instance: FakeRecognition;
      continuous = false;
      interimResults = false;
      onresult: ((event: { resultIndex: number; results: Array<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() { FakeRecognition.instance = this; }
    }
    vi.stubGlobal('SpeechRecognition', FakeRecognition);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json({ error: 'Sign in to use Breezy Piano AI access.' }, { status: 401 }))));
    render(<AiCoach context={{}} apiKey="test-key" aiVoiceEnabled={false} aiTranscriptionEnabled={false} autoSendEnabled={false} aiRealtimeEnabled={false} midiActive={false} inputNotes={[]} onAction={() => ({ ok: true, summary: '' })} onReadCapability={() => ({})} memories={[]} onMemoriesChange={() => {}} open />);
    await waitFor(() => expect(screen.getByLabelText('AI coach').getAttribute('data-chat-hydrated')).toBe('true'));
    fireEvent.click(screen.getByRole('button', { name: 'Start transcription' }));
    act(() => FakeRecognition.instance.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'open settings' } }] }));
    expect(await screen.findByText('Sign in to use Breezy Piano AI access.')).toBeTruthy();
  });

  it('routes a transcript through the latest deletion callback after the dialog context changes', async () => {
    class FakeRecognition {
      static instance: FakeRecognition | undefined;
      continuous = false;
      interimResults = false;
      onresult: ((event: { resultIndex: number; results: Array<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() { FakeRecognition.instance = this; }
    }
    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: FakeRecognition,
    });
    const props = { context: {}, apiKey: '', aiVoiceEnabled: false, aiTranscriptionEnabled: false, autoSendEnabled: false, aiRealtimeEnabled: false, midiActive: false, inputNotes: [], onAction: () => ({ ok: true as const, summary: '' }), onReadCapability: () => ({}), memories: [], onMemoriesChange: () => {}, open: true };
    const staleCallback = vi.fn(() => false);
    const currentCallback = vi.fn(() => true);
    const { rerender } = render(<AiCoach {...props} onVoiceConfirmation={staleCallback} />);
    await waitFor(() => expect(screen.getByLabelText('AI coach').getAttribute('data-chat-hydrated')).toBe('true'));
    fireEvent.click(screen.getByRole('button', { name: 'Start transcription' }));
    expect(FakeRecognition.instance?.interimResults).toBe(true);
    rerender(<AiCoach {...props} onVoiceConfirmation={currentCallback} />);

    act(() => FakeRecognition.instance?.onresult?.({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: 'delete' } }] }));
    expect(screen.getByRole('status', { name: 'Dictation in progress' })).toBeTruthy();
    expect(screen.queryByText('delete')).toBeNull();

    act(() => FakeRecognition.instance?.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'delete song' } }] }));

    expect(staleCallback).not.toHaveBeenCalled();
    expect(currentCallback).toHaveBeenCalledWith('delete song');
    expect(screen.getByText('delete song')).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Dictation in progress' })).toBeNull();
  });
});

describe('SETTINGS-56: development voice trace visibility', () => {
  it('shows a Voice traces toggle in Diagnostics, enabled by default', () => {
    window.localStorage.removeItem('breezypiano-show-voice-transcripts');
    const { unmount } = render(<DiagnosticsSettingsPanel verbose={false} onVerboseChange={vi.fn()} />);
    const toggle = screen.getByRole('switch', { name: 'Voice traces' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggle);
    expect(window.localStorage.getItem('breezypiano-show-voice-transcripts')).toBe('false');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    unmount();
    render(<DiagnosticsSettingsPanel verbose={false} onVerboseChange={vi.fn()} />);
    expect(screen.getByRole('switch', { name: 'Voice traces' }).getAttribute('aria-checked')).toBe('false');
  });
});

describe('SETTINGS-57: local voice clip capture', () => {
  it('keeps audio and transcript capture disabled by default and remembers the choice', () => {
    window.localStorage.removeItem('breezypiano-save-voice-clips');
    const { unmount } = render(<DiagnosticsSettingsPanel verbose={false} onVerboseChange={vi.fn()} />);
    const toggle = screen.getByRole('switch', { name: 'Save voice clips locally' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(window.localStorage.getItem('breezypiano-save-voice-clips')).toBe('true');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    unmount();
    render(<DiagnosticsSettingsPanel verbose={false} onVerboseChange={vi.fn()} />);
    expect(screen.getByRole('switch', { name: 'Save voice clips locally' }).getAttribute('aria-checked')).toBe('true');
  });
});

describe('AI-CHAT-160: microphone input state', () => {
  it('shows capture level and distinct speech-detected, recording, and transcription states', () => {
    const onClick = vi.fn();
    const { rerender } = render(<VoiceInputButton state="inactive" level={0} onClick={onClick} />);
    const inactive = screen.getByRole('button', { name: 'Start transcription' });
    expect(inactive.getAttribute('aria-pressed')).toBe('false');
    expect(inactive.querySelector('[data-testid="mic-inactive"]')).toBeTruthy();
    expect(inactive.className).not.toContain('text-amber');

    rerender(<VoiceInputButton state="listening" level={0.4} onClick={onClick} />);
    const active = screen.getByRole('button', { name: /stop transcription \(listening\)/i });
    expect(active.getAttribute('aria-pressed')).toBe('true');
    expect(active.querySelector('[data-testid="mic-active"]')).toBeTruthy();
    expect(active.className).toContain('text-amber');
    expect(active.style.background).toContain('40%');
    fireEvent.click(active);
    expect(onClick).toHaveBeenCalledOnce();

    rerender(<VoiceInputButton state="speech-detected" level={0.4} onClick={onClick} />);
    expect(screen.getByRole('button', { name: /speech detected/i }).className).toContain('animate-pulse');
    rerender(<VoiceInputButton state="recording" level={0.4} onClick={onClick} />);
    expect(screen.getByRole('button', { name: /recording speech/i }).className).toContain('ring-2');
    rerender(<VoiceInputButton state="listening" level={0.4} transcribing onClick={onClick} />);
    expect(screen.getByRole('button', { name: /transcribing/i }).querySelector('[data-testid="mic-transcribing"]')).toBeTruthy();
    rerender(<VoiceInputButton state="inactive" level={0} transcribing onClick={onClick} />);
    const stopped = screen.getByRole('button', { name: /start transcription \(transcribing\)/i });
    expect(stopped.getAttribute('aria-pressed')).toBe('false');
    expect(stopped.querySelector('[data-testid="mic-inactive"]')).toBeTruthy();
    expect(stopped.querySelector('[data-testid="mic-transcribing"]')).toBeTruthy();
  });
});

describe('SETTINGS-29/PIA-10-SETTINGS-001/002/003: restored settings sidebar', () => {
  it('SETTINGS-056: keeps the app visible behind the existing settings categories in a modal', () => {
    const onSelect = vi.fn();
    render(<><p>Chord explorer</p><SettingsDialogFrame open section="general" onSelect={onSelect} onClose={() => {}}><div>General settings</div></SettingsDialogFrame></>);
    expect(screen.getByText('Chord explorer')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Settings categories' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'MIDI' })).toBeTruthy();
    expect(screen.getAllByText('Settings').find((element) => element.tagName === 'P')?.className).toContain('py-2');
    expect(screen.getByTestId('settings-modal-content').className).toContain('sm:pt-4');
    expect(screen.getByText('General settings')).toBeTruthy();
  });

  it('SETTINGS-60: opens with focus on the Settings heading, not the selected Account category', async () => {
    render(<SettingsDialogFrame open section="general" onSelect={vi.fn()} onClose={vi.fn()}><div>General settings</div></SettingsDialogFrame>);
    const heading = screen.getByTestId('settings-modal-header');
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it('SETTINGS-51: keeps settings children mounted when the modal closes', () => {
    const mounted = vi.fn();
    const unmounted = vi.fn();
    function Probe() {
      useEffect(() => { mounted(); return unmounted; }, []);
      return <div>Account lifecycle</div>;
    }
    function Harness({ open }: { open: boolean }) {
      const [section, setSection] = useState<'general' | 'appearance' | 'midi' | 'ai' | 'shortcuts' | 'diagnostics'>('general');
      return <SettingsDialogFrame open={open} section={section} onSelect={setSection} onClose={vi.fn()}><div hidden={section !== 'general'}><Probe /></div></SettingsDialogFrame>;
    }
    const { rerender } = render(<Harness open />);
    expect(mounted).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'AI' }));
    expect(unmounted).not.toHaveBeenCalled();
    rerender(<Harness open={false} />);
    expect(unmounted).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('SETTINGS-59: stacks the settings categories above the content on narrow screens', () => {
    render(<SettingsDialogFrame open section="general" onSelect={vi.fn()} onClose={vi.fn()}><div>General settings</div></SettingsDialogFrame>);
    expect(screen.getByRole('dialog', { name: 'Settings' }).className).toContain('flex-col');
    expect(screen.getByRole('navigation', { name: 'Settings categories' }).className).toContain('overflow-x-auto');
  });

  it('shows settings categories with the regular rounded highlight and no back control', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<SettingsSidebarMenu section="general" onSelect={onSelect} onClose={onClose} />);
    expect(screen.getByRole('navigation', { name: 'Settings categories' })).toBeTruthy();
    const selected = screen.getByRole('button', { name: 'Account' });
    expect(selected.getAttribute('aria-current')).toBe('page');
    expect(selected.className).toContain('rounded-lg');
    fireEvent.click(screen.getByRole('button', { name: 'MIDI' }));
    expect(onSelect).toHaveBeenCalledWith('midi');
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Back to app' })).toBeNull();
  });

  it('keeps the footer control compact and aligned with the category rows', () => {
    render(<SettingsSidebarButton onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Settings' }).className).toContain('h-10');
    expect(screen.getByRole('button', { name: 'Settings' }).className).toContain('px-3');
  });

  it('restores the origin view after a page reload', () => {
    const saved = serializeNavigationState({ activeView: 'settings', selectedSongId: 'song-1', settingsReturnView: 'songs' });
    expect(parseNavigationState(saved)).toMatchObject({ activeView: 'settings', selectedSongId: 'song-1', settingsReturnView: 'songs' });
    expect(parseNavigationState(JSON.stringify({ activeView: 'settings' }))?.settingsReturnView).toBe('chord-explorer');
  });

  it('SETTINGS-30: leaves Settings open when a child dialog owns Escape', () => {
    expect(shouldCloseSettingsOnEscape('Escape', true)).toBe(false);
    expect(shouldCloseSettingsOnEscape('Escape', false)).toBe(true);
    expect(shouldCloseSettingsOnEscape('Enter', false)).toBe(false);
  });

  it('SONG-VIEW-031: restores the selected Falling mode after reload', () => {
    const saved = serializeNavigationState({ activeView: 'songs', selectedSongId: 'song-1', settingsReturnView: 'chord-explorer', selectedSongVisualMode: 'falling-notes' });
    expect(parseNavigationState(saved)).toMatchObject({ activeView: 'songs', selectedSongId: 'song-1', selectedSongVisualMode: 'falling-notes' });
    expect(parseNavigationState(JSON.stringify({ activeView: 'songs', selectedSongVisualMode: 'invalid' }))).not.toHaveProperty('selectedSongVisualMode');
  });

  it('SETTINGS-29: hides the New song shortcut while Settings replaces app navigation', () => {
    expect(shouldShowNewSongShortcut('settings')).toBe(false);
    expect(shouldShowNewSongShortcut('songs')).toBe(true);
    expect(shouldShowNewSongShortcut('songs-create')).toBe(false);
  });

  it('SETTINGS-51: keeps the account sync panel mounted while showing it only in Account settings', () => {
    expect(shouldShowAccountSettingsPanel('settings', 'general')).toBe(true);
    expect(shouldShowAccountSettingsPanel('settings', 'ai')).toBe(false);
    expect(shouldShowAccountSettingsPanel('songs', 'general')).toBe(false);
  });
});

describe('ACCOUNT-070: global piano shortcuts respect interactive controls', () => {
  it('does not consume keyboard activation on buttons, links, or menu items', () => {
    const button = document.createElement('button');
    const link = document.createElement('a');
    link.href = '#';
    const menuItem = document.createElement('div');
    menuItem.setAttribute('role', 'menuitem');
    expect(isInteractiveShortcutTarget(button)).toBe(true);
    expect(isInteractiveShortcutTarget(link)).toBe(true);
    expect(isInteractiveShortcutTarget(menuItem)).toBe(true);
    expect(isInteractiveShortcutTarget(document.createElement('main'))).toBe(false);
  });

  it('ACCOUNT-075: treats account menu items as interactive for Escape shortcuts', () => {
    const menuItem = document.createElement('div');
    menuItem.setAttribute('role', 'menuitem');
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    menu.appendChild(menuItem);
    expect(shouldClearChordOnEscape(menuItem)).toBe(false);
    expect(shouldClearChordOnEscape(menu)).toBe(false);
    expect(shouldClearChordOnEscape(document.createElement('main'))).toBe(true);
  });
});

describe('SETTINGS-48: diagnostics contains only its own controls', () => {
  it('shows verbose logging and automatic local archive details', () => {
    const onVerboseChange = vi.fn();
    render(<DiagnosticsSettingsPanel verbose={false} onVerboseChange={onVerboseChange} />);
    expect(screen.getByRole('switch', { name: 'Verbose guide logs' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Verbose guide logs' }).closest('.bg-blue-50')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Voice traces' }).closest('.bg-blue-50')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Save voice clips locally' }).closest('.bg-blue-50')).toBeTruthy();
    expect(screen.getByText('Include raw clicks, keyboard presses, and MIDI events.')).toBeTruthy();
    expect(screen.getByText('Show recognized voice messages in the chat while diagnosing dictation.')).toBeTruthy();
    expect(screen.getByText(/Save submitted audio clips and transcripts/)).toBeTruthy();
    expect(screen.getByText(/saved to web\/artifacts\/guide-logs/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Export diagnostics' })).toBeNull();
    expect(screen.queryByLabelText('OpenAI API key')).toBeNull();
  });

  it('places the Diagnostics heading above its controls', () => {
    render(<DiagnosticsSettingsPanel title="Diagnostics" verbose={false} onVerboseChange={vi.fn()} />);
    const title = screen.getByRole('heading', { name: 'Diagnostics' });
    const control = screen.getByRole('switch', { name: 'Verbose guide logs' });
    expect(title.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('SETTINGS-50: local AI activity context setting', () => {
  it('exposes its enabled state and reports a toggle', () => {
    const onEnabledChange = vi.fn();
    render(<PracticeActivitySetting enabled onEnabledChange={onEnabledChange} />);
    const setting = screen.getByRole('switch', { name: 'Include activity summary in AI context' });
    expect(setting.closest('.bg-blue-50')).toBeTruthy();
    expect(screen.getByText('Local development setting for testing hidden practice context.')).toBeTruthy();
    expect(setting.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(setting);
    expect(onEnabledChange.mock.calls[0]?.[0]).toBe(false);
  });
});

describe('ACCOUNT-039/040/037: recoverable account sync and local-only credentials', () => {
  it('retains a failed account snapshot by user and keeps credentials across domain cleanup', async () => {
    const snapshot = { pinnedChords: [], songs: [{ id: 'song', title: 'Local', artist: '', sections: [] }], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {} };
    await writePendingAccountSnapshot('user-1', snapshot);
    expect((await readPendingAccountSnapshot('user-1'))?.songs).toEqual(snapshot.songs);
    expect(await readPendingAccountSnapshot('user-2')).toBeNull();
    writeBrowserCredentials({ openAiKey: 'local-key', selectedMidiInputId: 'device-1' });
    await clearBrowserPersistence();
    expect((await readBrowserData()).settings).toMatchObject({ openAiKey: 'local-key', selectedMidiInputId: 'device-1' });
    await clearPendingAccountSnapshot('user-1');
    window.localStorage.removeItem('breezypiano-browser-credentials');
  });
});

describe('COMPONENT-001: button behavior', () => {
  it('calls its action when enabled and blocks clicks when disabled', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Play chord</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Play chord' }));
    expect(onClick).toHaveBeenCalledOnce();

    rerender(
      <Button onClick={onClick} disabled>
        Unavailable
      </Button>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Unavailable' }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('COMPONENT-002: piano keyboard interaction', () => {
  it('GLOBAL-KEYBOARD-016: hovered keys tint faintly and emphasize their note labels', () => {
    const { container } = render(
      <PianoKeyboard activeNotes={[]} previewNotes={[61, 64]} fitToWidth />,
    );
    const whiteKey = container.querySelector<HTMLElement>('[data-midi="62"]')!;
    const blackKey = container.querySelector<HTMLElement>('[data-midi="63"]')!;
    const greyWhiteKey = container.querySelector<HTMLElement>('[data-midi="64"]')!;
    const greyBlackKey = container.querySelector<HTMLElement>('[data-midi="61"]')!;
    expect(whiteKey.className).toContain('hover:from-stone-200/50');
    expect(whiteKey.className).toContain('hover:to-stone-300/50');
    expect(blackKey.className).toContain('hover:from-stone-500');
    expect(blackKey.className).not.toContain('hover:from-stone-500/');
    expect(greyWhiteKey.className).toContain('hover:from-stone-200');
    expect(greyWhiteKey.className).toContain('hover:to-stone-400/90');
    expect(greyWhiteKey.className).not.toContain('dark:hover:');
    expect(greyBlackKey.className).toContain('hover:from-stone-300');
    expect(greyBlackKey.className).not.toContain('hover:from-stone-300/');
    expect(whiteKey.querySelector('small')?.className).toContain('group-hover/piano-key:font-bold');
    expect(whiteKey.querySelector('small')?.className).toContain('group-hover/piano-key:scale-115');
    expect(blackKey.querySelector('small')?.className).toContain('group-hover/piano-key:text-zinc-200');
  });

  it('emits the selected MIDI note and exposes its pressed state', () => {
    const onToggleNote = vi.fn();
    render(
      <PianoKeyboard
        activeNotes={[60]}
        interactive
        onToggleNote={onToggleNote}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'C4' }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'D4' }));
    expect(onToggleNote).toHaveBeenCalledWith(62);
  });

  it('SONG-KEYBOARD-005/006: current guidance matches selected grey without upcoming keys', () => {
    const { rerender } = render(
      <PianoKeyboard
        activeNotes={[]}
        hintNotes={[60, 61]}
        guided
        interactive
      />,
    );

    const currentKey = screen.getByRole('button', { name: 'C4' });
    const currentBlackKey = screen.getByRole('button', { name: 'C#4' });
    expect(currentKey.className).toContain('from-stone-100');
    expect(currentKey.className).toContain('to-stone-300/70');
    expect(currentKey.className).not.toContain('ring-');
    expect(currentBlackKey.className).toContain('from-stone-400');
    expect(currentBlackKey.className).not.toContain('stone-400/');
    expect(currentBlackKey.className).not.toContain('ring-');
    expect(currentKey.className).not.toMatch(/opacity-/);
    expect(currentBlackKey.className).not.toMatch(/opacity-/);
    const guidedWhiteClass = currentKey.className;
    const guidedBlackClass = currentBlackKey.className;
    rerender(<PianoKeyboard activeNotes={[]} previewNotes={[60, 61]} interactive />);
    expect(screen.getByRole('button', { name: 'C4' }).className).toBe(guidedWhiteClass);
    expect(screen.getByRole('button', { name: 'C#4' }).className).toBe(guidedBlackClass);
  });

  it('CHORD-EXPLORER-KEYBOARD-9: centers around active and gray preview notes together', () => {
    const onScrollLeftChange = vi.fn();
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { callback(0); return 0; });
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') === 'application') return new DOMRect(10, 0, 400, 100);
      const midi = Number(this.getAttribute('data-midi'));
      return Number.isFinite(midi) ? new DOMRect((midi - 21) * 20, 0, 20, 100) : new DOMRect();
    });
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 400 : 0; });
    const scrollWidth = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 2000 : 0; });
    try {
      render(<PianoKeyboard activeNotes={[60]} previewNotes={[96]} centerPreviewNotesWithActive interactive onScrollLeftChange={onScrollLeftChange} />);
      expect(onScrollLeftChange).toHaveBeenCalledWith(940);
    } finally {
      requestFrame.mockRestore();
      bounds.mockRestore();
      clientWidth.mockRestore();
      scrollWidth.mockRestore();
    }
  });

  it('AI-CHAT-116: inline preview sequences center on sounding notes only', () => {
    const onScrollLeftChange = vi.fn();
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { callback(0); return 0; });
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') === 'application') return new DOMRect(10, 0, 400, 100);
      const midi = Number(this.getAttribute('data-midi'));
      return Number.isFinite(midi) ? new DOMRect((midi - 21) * 20, 0, 20, 100) : new DOMRect();
    });
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 400 : 0; });
    const scrollWidth = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 2000 : 0; });
    try {
      render(<PianoKeyboard activeNotes={[60]} previewNotes={[96]} interactive onScrollLeftChange={onScrollLeftChange} />);
      expect(onScrollLeftChange).toHaveBeenCalledWith(580);
    } finally {
      requestFrame.mockRestore();
      bounds.mockRestore();
      clientWidth.mockRestore();
      scrollWidth.mockRestore();
    }
  });

  it('CHORD-EXPLORER-KEYBOARD-10: starts at C4 when no notes are selected', () => {
    const onScrollLeftChange = vi.fn();
    const previousScrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo');
    const scrollTo = vi.fn(function (this: HTMLElement, options?: ScrollToOptions) {
      this.scrollLeft = options?.left ?? 0;
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo });
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { callback(0); return 0; });
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') === 'application') return new DOMRect(10, 0, 400, 100);
      const midi = Number(this.getAttribute('data-midi'));
      return Number.isFinite(midi) ? new DOMRect((midi - 21) * 20, 0, 20, 100) : new DOMRect();
    });
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 400 : 0; });
    const scrollWidth = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 2000 : 0; });
    try {
      render(<PianoKeyboard activeNotes={[]} previewNotes={[60, 64, 67]} centerPreviewNotesWithActive initialCenterNote={60} interactive onScrollLeftChange={onScrollLeftChange} />);
      expect(onScrollLeftChange).toHaveBeenCalledWith(580);
      expect(scrollTo).toHaveBeenCalledWith({ left: 580, behavior: 'instant' });
    } finally {
      if (previousScrollTo) Object.defineProperty(HTMLElement.prototype, 'scrollTo', previousScrollTo);
      else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
      requestFrame.mockRestore();
      bounds.mockRestore();
      clientWidth.mockRestore();
      scrollWidth.mockRestore();
    }
  });

  it('SONG-VIEW-033/044: marks white and black song pitches for centering without highlighting them', () => {
    const onScrollLeftChange = vi.fn();
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { callback(0); return 0; });
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') === 'application') return new DOMRect(10, 0, 400, 100);
      const midi = Number(this.getAttribute('data-midi'));
      return Number.isFinite(midi) ? new DOMRect((midi - 21) * 20, 0, 20, 100) : new DOMRect();
    });
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 400 : 0; });
    const scrollWidth = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 2000 : 0; });
    try {
      const { container } = render(<PianoKeyboard activeNotes={[]} centerNotes={[36, 66, 72]} interactive onScrollLeftChange={onScrollLeftChange} />);
      expect(screen.getByRole('button', { name: 'C2' }).getAttribute('data-center')).toBe('true');
      expect(container.querySelector('[data-midi="66"]')?.getAttribute('data-center')).toBe('true');
      expect(screen.getByRole('button', { name: 'C5' }).getAttribute('data-center')).toBe('true');
      expect(screen.getByRole('button', { name: 'C2' }).getAttribute('aria-pressed')).toBe('false');
      expect(onScrollLeftChange).toHaveBeenCalledWith(460);
    } finally {
      requestFrame.mockRestore();
      bounds.mockRestore();
      clientWidth.mockRestore();
      scrollWidth.mockRestore();
    }
  });

  it('SONG-VIEW-034: does not re-center the song pitch range when held notes remain safely visible', () => {
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { callback(0); return 0; });
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    const originalScrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo');
    const scrollTo = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo });
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') === 'application') return new DOMRect(10, 0, 400, 100);
      const midi = Number(this.getAttribute('data-midi'));
      return Number.isFinite(midi) ? new DOMRect(200 + (midi - 60) * 20, 0, 20, 100) : new DOMRect();
    });
    try {
      const { rerender } = render(<PianoKeyboard activeNotes={[]} centerNotes={[60, 62]} interactive />);
      rerender(<PianoKeyboard activeNotes={[60]} centerNotes={[60, 62]} interactive />);
      expect(scrollTo.mock.calls.map(([options]) => options?.behavior)).toEqual(['instant']);
      now.mockReturnValue(500);
      rerender(<PianoKeyboard activeNotes={[21]} centerNotes={[60, 62]} interactive />);
      expect(scrollTo.mock.calls.map(([options]) => options?.behavior)).toEqual(['instant', 'smooth']);
    } finally {
      requestFrame.mockRestore();
      now.mockRestore();
      if (originalScrollTo) Object.defineProperty(HTMLElement.prototype, 'scrollTo', originalScrollTo);
      else Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
      bounds.mockRestore();
    }
  });

  it('SONG-VIEW-034: ignores preview notes while a song pitch range controls centering', () => {
    const requestFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { callback(0); return 0; });
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    const originalScrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo');
    const scrollTo = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo });
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') === 'application') return new DOMRect(10, 0, 400, 100);
      const midi = Number(this.getAttribute('data-midi'));
      const scrollLeft = this.closest('[role="application"]')?.scrollLeft ?? 0;
      return Number.isFinite(midi) ? new DOMRect((midi - 21) * 20 - scrollLeft, 0, 20, 100) : new DOMRect();
    });
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 400 : 0; });
    const scrollWidth = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'application' ? 2000 : 0; });
    try {
      const { rerender } = render(<PianoKeyboard activeNotes={[]} centerNotes={[60]} centerActiveNotes={false} interactive />);
      expect(scrollTo.mock.calls.map(([options]) => options?.behavior)).toEqual(['instant']);
      now.mockReturnValue(1000);
      rerender(<PianoKeyboard activeNotes={[]} previewNotes={[96]} centerNotes={[60]} centerActiveNotes={false} interactive />);
      expect(scrollTo.mock.calls.map(([options]) => options?.behavior)).toEqual(['instant']);
    } finally {
      requestFrame.mockRestore();
      now.mockRestore();
      if (originalScrollTo) Object.defineProperty(HTMLElement.prototype, 'scrollTo', originalScrollTo);
      else Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
      bounds.mockRestore();
      clientWidth.mockRestore();
      scrollWidth.mockRestore();
    }
  });
});

describe('COMPONENT-003: AI chord visual', () => {
  it('shows the chord, keyboard, and explanation', () => {
    render(
      <AiVisualCard
        visual={{
          type: 'chord',
          chord: 'C',
          description: 'Play together.',
          benefit: 'Hear the shape.',
        }}
      />,
    );

    expect(screen.getByText('C')).toBeTruthy();
    expect(
      screen.getByRole('application', { name: 'C AI keyboard scroll area' }),
    ).toBeTruthy();
    expect(screen.getByText('Play together.')).toBeTruthy();
  });

  it('announces practice feedback accessibly', () => {
    const visual = { type: 'chord' as const, chord: 'C' };
    const feedback = new WeakMap([
      [
        visual,
        { kind: 'success' as const, text: 'Nice playing.', token: 'success' },
      ],
    ]);
    render(
      <AiVisualFeedbackContext.Provider value={feedback}>
        <AiVisualCard visual={visual} />
      </AiVisualFeedbackContext.Provider>,
    );

    expect(screen.getByRole('status').textContent).toContain('Nice playing.');
  });
});

describe('AI-CHAT-135: restored inline practice visual state', () => {
  it('highlights played notes after chat visuals survive JSON persistence', () => {
    const restored = JSON.parse(JSON.stringify({
      id: 'assistant-1',
      visuals: [{ type: 'chord', chord: 'C' }],
      parts: [{ type: 'visual', visual: { type: 'chord', chord: 'C' } }],
    })) as { id: string; visuals: unknown[]; parts: Array<{ type: string; visual: { type: 'chord'; chord: string } }> };
    expect(restored.visuals[0]).not.toBe(restored.parts[0]!.visual);
    const state = { [chatVisualKey(restored.id, 0)]: [60] };
    const activeNotes = chatVisualState(state, restored.id, 0) ?? [];
    const { container } = render(<AiVisualCard visual={restored.parts[0]!.visual} userActiveNotes={activeNotes} />);

    expect(container.querySelector('[data-midi="60"][data-active="true"]')).toBeTruthy();
  });
});

describe('COMPONENT-004: note timeline', () => {
  it('renders note labels and guided state from song data', () => {
    render(
      <SongNoteTimeline
        song={{ sections: [] }}
        section={{
          id: 'verse',
          progression: '',
          noteEvents: [
            { id: 'n1', pitch: 60, start: 0, duration: 1, hand: 'right' },
          ],
        }}
        guided
      />,
    );

    expect(
      screen.getByTestId('song-note-timeline').getAttribute('data-guided'),
    ).toBe('true');
    expect(screen.getByLabelText('Note C4')).toBeTruthy();
  });

  it('renders the active occurrence at the retained shared cursor', () => {
    const song = { bpm: 120, sections: [{ id: 'verse', progression: '', noteEvents: [
      { id: 'first', pitch: 60, start: 0, duration: 0.5, hand: 'right' as const },
      { id: 'second', pitch: 72, start: 1, duration: 0.5, hand: 'right' as const },
    ] }] };
    const cursorMs = 500;
    render(<SongNoteTimeline song={song} section={song.sections[0]!} playbackFrame={songPlaybackFrameAt([
      { id: 'first', pitch: 60, start: 0, duration: 250, sectionId: 'verse', chordIndex: -1 },
      { id: 'second', pitch: 72, start: 500, duration: 250, sectionId: 'verse', chordIndex: -1 },
    ], cursorMs)} />);

    expect(screen.getByTestId('song-note-timeline').getAttribute('data-cursor-ms')).toBe('500');
    expect(screen.getByLabelText('Note C5').getAttribute('data-note-active')).toBe('true');
    expect(screen.getByLabelText('Note C4').getAttribute('data-note-active')).toBeNull();
  });

  it('SONG-VIEW-017/018: falling notes touch the keyboard only at their scheduled time and keep falling after it', () => {
    const song = { bpm: 120, sections: [{ id: 'verse', progression: '', noteEvents: [
      { id: 'c', pitch: 36, start: 0, duration: 1, hand: 'left' as const },
      { id: 'e', pitch: 40, start: 0, duration: 1, hand: 'left' as const },
      { id: 'g', pitch: 43, start: 0, duration: 1, hand: 'left' as const },
      { id: 'future-c', pitch: 48, start: 1, duration: 1, hand: 'right' as const },
    ] }] };
    const occurrences = song.sections[0]!.noteEvents.map((note) => ({ ...note, start: note.start * 500, duration: 500, sectionId: 'verse', chordIndex: -1 }));
    render(<SongNoteTimeline song={song} section={song.sections[0]!} keyboardAligned playing playedNotes={[36, 40, 43, 48]} playbackFrame={songPlaybackFrameAt(occurrences, 250)} />);

    for (const label of ['Note C2', 'Note E2', 'Note G2']) {
      const note = screen.getByLabelText(label);
      expect(note.getAttribute('data-note-contact')).toBe('true');
      expect(note.getAttribute('data-note-active')).toBe('true');
    }
    expect(screen.getByLabelText('Note C3').getAttribute('data-note-active')).toBeNull();

    cleanup();
    render(<SongNoteTimeline song={song} section={song.sections[0]!} keyboardAligned playbackFrame={songPlaybackFrameAt(occurrences, 1500)} />);
    for (const label of ['Note C2', 'Note E2', 'Note G2']) {
      const note = screen.getByLabelText(label);
      expect(note.getAttribute('data-fallen-below-keyboard')).toBe('true');
      expect(note.isConnected).toBe(true);
    }
  });

  it('SONG-VIEW-017/021: a held correct chord falls through the keyboard during its full duration', () => {
    const song = { bpm: 96, sections: [{ id: 'verse', progression: '', noteEvents: [
      { id: 'c', pitch: 60, start: 0, duration: 1.92, hand: 'right' as const },
      { id: 'e', pitch: 64, start: 0, duration: 1.92, hand: 'right' as const },
      { id: 'g', pitch: 67, start: 0, duration: 1.92, hand: 'right' as const },
    ] }] };
    const occurrences = buildSongNoteTimeline(song);
    const { rerender } = render(<SongNoteTimeline song={song} section={song.sections[0]!} keyboardAligned playing guided playedNotes={[60, 64, 67]} playbackFrame={songPlaybackFrameAt(occurrences, 600)} />);
    const note = screen.getByLabelText('Note C4');

    expect(note.getAttribute('data-note-active')).toBe('true');
    expect(note.style.top).toBe('76%');
    expect(screen.getByTestId('song-note-timeline').getAttribute('data-falls-through')).toBe('true');

    rerender(<SongNoteTimeline song={song} section={song.sections[0]!} keyboardAligned playing guided playedNotes={[60, 64, 67]} playbackFrame={songPlaybackFrameAt(occurrences, 1500)} />);
    expect(screen.getByLabelText('Note C4').style.top).toBe('112%');
    expect(screen.getByLabelText('Note C4').getAttribute('data-fallen-below-keyboard')).toBe('true');
  });

  it('SONG-VIEW-021: global falling playback highlights correctly held song-wide occurrences', () => {
    const song = { bpm: 96, sections: [{ id: 'verse', name: 'Verse', progression: 'C' }] };
    const occurrences = buildSongNoteTimeline(song);
    render(<SongNoteTimeline song={song} keyboardAligned guided playing playedNotes={[60, 64, 67]} playbackFrame={songPlaybackFrameAt(occurrences, 600)} />);

    for (const label of ['Note C4', 'Note E4', 'Note G4']) expect(screen.getByLabelText(label).getAttribute('data-note-active')).toBe('true');
  });

  it('SONG-VIEW-029: reuses the derived song timeline across playback cursor updates', () => {
    const song = { bpm: 96, sections: [{ id: 'verse', name: 'Verse', progression: 'C' }] };
    const occurrences = buildSongNoteTimeline(song);
    const frame = songPlaybackFrameAt(occurrences, 0);
    const build = vi.spyOn(songNoteTimelineModule, 'buildSongNoteTimeline');
    const { rerender } = render(<SongNoteTimeline song={song} keyboardAligned guided playing playbackFrame={frame} />);
    rerender(<SongNoteTimeline song={song} keyboardAligned guided playing playbackFrame={{ ...frame, cursorMs: 16 }} />);

    expect(build).toHaveBeenCalledTimes(1);
    build.mockRestore();
  });

  it('SONG-VIEW-030: omits guided notes outside the visible runway', () => {
    const song = { bpm: 120, sections: [{ id: 'verse', progression: '', noteEvents: [
      { id: 'near', pitch: 60, start: 0, duration: 1, hand: 'right' as const },
      { id: 'far', pitch: 67, start: 24, duration: 1, hand: 'right' as const },
    ] }] };
    render(<SongNoteTimeline song={song} keyboardAligned guided playing playbackFrame={songPlaybackFrameAt(buildSongNoteTimeline(song), 0)} />);

    expect(screen.getByLabelText('Note C4')).toBeTruthy();
    expect(screen.queryByLabelText('Note G4')).toBeNull();
  });

  it('SONG-VIEW-026/027: paused falling notes leave a bar of runway and keep pitch names accessible only', () => {
    const song = { bpm: 120, sections: [{ id: 'verse', progression: '', noteEvents: [
      { id: 'first', pitch: 60, start: 0, duration: 1, hand: 'right' as const },
      { id: 'last', pitch: 67, start: 12, duration: 1, hand: 'right' as const },
    ] }] };
    render(<SongNoteTimeline song={song} keyboardAligned />);
    const timeline = screen.getByTestId('song-note-timeline');

    expect(screen.getByLabelText('Note C4').textContent).toBe('');
    expect(screen.getByLabelText('Note C4').getAttribute('aria-label')).toBe('Note C4');
    expect((timeline.firstElementChild as HTMLElement).style.minHeight).toBe('max(100%, 1632px)');
  });

  it('SONG-VIEW-024: the idle falling timeline scrolls vertically, while guided playback stays fixed', () => {
    const song = { bpm: 120, sections: [{ id: 'verse', progression: '', noteEvents: [
      { id: 'c', pitch: 60, start: 0, duration: 1, hand: 'right' as const },
      { id: 'g', pitch: 67, start: 12, duration: 1, hand: 'right' as const },
    ] }] };
    const section = song.sections[0]!;
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(2000);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(500);
    const { rerender } = render(<SongNoteTimeline song={song} section={section} keyboardAligned />);

    expect(screen.getByTestId('song-note-timeline').getAttribute('data-scrollable')).toBe('true');
    expect(screen.getByRole('region', { name: 'Falling notes timeline' }).getAttribute('tabindex')).toBe('0');
    const timeline = screen.getByRole('region', { name: 'Falling notes timeline' });
    expect(timeline.scrollTop).toBe(timeline.scrollHeight - timeline.clientHeight);
    expect(Number.parseFloat(screen.getByLabelText('Note C4').style.top)).toBeGreaterThan(Number.parseFloat(screen.getByLabelText('Note G4').style.top));
    expect(screen.getByLabelText('Note C4').style.top).toBe('1500px');

    rerender(<SongNoteTimeline song={song} section={section} keyboardAligned guided playing playbackFrame={songPlaybackFrameAt([], 0)} />);
    expect(screen.getByTestId('song-note-timeline').getAttribute('data-scrollable')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Falling notes timeline' })).toBeNull();
  });
});

describe('SONG-NOTES-019: responsive sheet notation and source-authored slurs', () => {
  it('SONG-NOTES-025: moves the playhead without re-engraving unchanged notation', () => {
    const section = { id: 'verse', progression: '', noteEvents: [
      { id: 'c4', pitch: 60, start: 0, duration: 1, hand: 'right' as const },
    ] };
    const song = { bpm: 100, sections: [section] };
    const notes = buildSongNoteTimeline(song);
    const { container, rerender } = render(<SongStaffNotation
      song={song}
      section={section}
      playing
      playbackFrame={songPlaybackFrameAt(notes, 0)}
    />);
    const renderer = container.querySelector('[data-notation-renderer]')!;
    const redraw = vi.spyOn(renderer, 'replaceChildren');

    rerender(<SongStaffNotation song={song} section={section} playing playbackFrame={songPlaybackFrameAt(notes, 16)} />);

    expect(redraw).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="notation-playhead"]')?.getAttribute('data-cursor-ms')).toBe('16');
  });

  it('SONG-NOTES-026: advances active-note feedback without re-engraving at a note boundary', () => {
    const section = { id: 'verse', progression: '', noteEvents: [
      { id: 'c4', pitch: 60, start: 0, duration: 1, hand: 'right' as const },
      { id: 'e4', pitch: 64, start: 1, duration: 1, hand: 'right' as const },
    ] };
    const song = { bpm: 100, sections: [section] };
    const notes = buildSongNoteTimeline(song);
    const { container, rerender } = render(<SongStaffNotation song={song} section={section} playing playbackFrame={songPlaybackFrameAt(notes, 0)} />);
    const renderer = container.querySelector('[data-notation-renderer]')!;
    const redraw = vi.spyOn(renderer, 'replaceChildren');

    rerender(<SongStaffNotation song={song} section={section} playing playbackFrame={songPlaybackFrameAt(notes, 600)} />);

    expect(redraw).not.toHaveBeenCalled();
    expect(container.querySelector('[data-note-pitch="C4"]')?.getAttribute('data-note-occurrence-active')).toBeNull();
    expect(container.querySelector('[data-note-pitch="E4"]')?.getAttribute('data-note-occurrence-active')).toBe('true');
  });

  it('SONG-NOTES-021: engraves simultaneous notes in one hand as a chord', () => {
    const score = normalizeScoreDraft({ title: 'Chord', sections: [{ id: 'verse', name: 'Verse', notes: [
      { id: 'c4', pitch: 60, startTick: 0, durationTicks: 960, hand: 'right' },
      { id: 'e4', pitch: 64, startTick: 0, durationTicks: 960, hand: 'right' },
      { id: 'g4', pitch: 67, startTick: 0, durationTicks: 960, hand: 'right' },
    ] }] });
    expect(score.ok).toBe(true);
    if (!score.ok) return;
    const { container } = render(<SongStaffNotation
      song={{ bpm: 100, sections: [], score: score.value }}
      section={{ id: 'verse', progression: '', noteEvents: [] }}
    />);
    expect(container.querySelector('[data-note-pitches="C4,E4,G4"]')).toBeTruthy();
  });

  it('SONG-NOTES-027: aligns simultaneous notes with independent durations', () => {
    const section = { id: 'verse', progression: '', noteEvents: [
      { id: 'c4', pitch: 60, start: 0, duration: 2, hand: 'right' as const },
      { id: 'e4', pitch: 64, start: 0, duration: 1, hand: 'right' as const },
    ] };
    const { container } = render(<SongStaffNotation song={{ bpm: 100, sections: [section] }} section={section} />);
    const sustained = container.querySelector('[data-note-pitch="C4"]')!;
    const quarter = container.querySelector('[data-note-pitch="E4"]')!;
    expect(sustained.getAttribute('data-note-x')).toBe(quarter.getAttribute('data-note-x'));
    expect(sustained.getAttribute('data-note-end')).not.toBe(quarter.getAttribute('data-note-end'));
  });

  it('SONG-NOTES-027: sizes long scores to keep measures legible', () => {
    const section = { id: 'verse', progression: '', noteEvents: Array.from({ length: 64 }, (_, index) => ({ id: `n${index}`, pitch: 60, start: index, duration: 1, hand: 'right' as const })) };
    const { container } = render(<SongStaffNotation song={{ bpm: 100, sections: [section] }} section={section} />);
    expect(Number((container.querySelector('[data-notation-renderer]') as HTMLElement)?.dataset.scoreWidth)).toBeGreaterThanOrEqual(16 * 180);
  });

  it('SONG-NOTES-028: interpolates the opening-rest playhead from the score edge', () => {
    const section = { id: 'verse', progression: '', noteEvents: [{ id: 'first', pitch: 60, start: 1, duration: 1, hand: 'right' as const }] };
    const { container } = render(<SongStaffNotation song={{ bpm: 100, sections: [section] }} section={section} playbackFrame={songPlaybackFrameAt(buildSongNoteTimeline({ bpm: 100, sections: [section] }), 100)} />);
    const cursorX = Number(container.querySelector('[data-testid="notation-playhead"]')?.getAttribute('data-cursor-x'));
    const firstNoteX = Number(container.querySelector('[data-note-pitch="C4"]')?.getAttribute('data-note-x'));
    expect(cursorX).toBeGreaterThan(54);
    expect(cursorX).toBeLessThan(firstNoteX);
  });

  it('SONG-NOTES-030: ends one section cursor when the next section starts', () => {
    const first = { id: 'first', progression: '', noteEvents: [{ id: 'a', pitch: 60, start: 0, duration: 1, hand: 'right' as const }] };
    const second = { id: 'second', progression: '', noteEvents: [{ id: 'b', pitch: 64, start: 0, duration: 1, hand: 'right' as const }] };
    const song = { bpm: 100, sections: [first, second] };
    const timeline = buildSongNoteTimeline(song);
    const { container } = render(<SongStaffNotation song={song} section={first} playbackFrame={songPlaybackFrameAt(timeline, 2000)} />);
    expect(container.querySelector('[data-testid="notation-playhead"]')).toBeNull();
  });

  it('SONG-NOTES-022: outlines guided targets and brightens only the correctly played target note', () => {
    const section = { id: 'verse', progression: '', noteEvents: [
      { id: 'c4', pitch: 60, start: 0, duration: 1, hand: 'right' as const },
      { id: 'e4', pitch: 64, start: 0, duration: 1, hand: 'right' as const },
    ] };
    const { container, rerender } = render(<SongStaffNotation
      song={{ bpm: 100, sections: [section] }}
      section={section}
      guided
      targetPitches={[60, 64]}
      playbackFrame={songPlaybackFrameAt([
        { id: 'c4', pitch: 60, start: 0, duration: 600, sectionId: 'verse', chordIndex: 0 },
        { id: 'e4', pitch: 64, start: 0, duration: 600, sectionId: 'verse', chordIndex: 0 },
      ], 0)}
    />);
    const chord = container.querySelector('[data-note-pitches="C4,E4"]');
    expect(chord?.getAttribute('data-note-active')).toBeNull();
    expect(chord?.querySelector('[data-notehead-pitch="C4"]')?.getAttribute('data-notehead-target')).toBe('true');
    expect(chord?.querySelector('[data-notehead-pitch="C4"]')?.getAttribute('data-notehead-correct')).toBeNull();
    expect(chord?.querySelector('[data-notehead-pitch="E4"] text')?.getAttribute('stroke')).toBe('#fbbf24');
    rerender(<SongStaffNotation song={{ bpm: 100, sections: [section] }} section={section} guided playedNotes={[60]} targetPitches={[60, 64]} />);
    const updatedChord = container.querySelector('[data-note-pitches="C4,E4"]');
    expect(updatedChord?.querySelector('[data-notehead-pitch="C4"]')?.getAttribute('data-notehead-correct')).toBe('true');
    expect(updatedChord?.querySelector('[data-notehead-pitch="E4"]')?.getAttribute('data-notehead-correct')).toBeNull();
    expect(container.querySelector('[data-chord-complete]')).toBeNull();
  });

  it('SONG-NOTES-029: limits repeated-pitch guidance to the current occurrence', () => {
    const section = { id: 'verse', progression: '', noteEvents: [
      { id: 'c4-1', pitch: 60, start: 0, duration: 1, hand: 'right' as const },
      { id: 'c4-2', pitch: 60, start: 1, duration: 1, hand: 'right' as const },
    ] };
    const { container } = render(<SongStaffNotation song={{ bpm: 100, sections: [section] }} section={section} guided playedNotes={[60]} targetPitches={[60]} targetStartMs={0} />);
    const noteGroups = container.querySelectorAll('[data-note-pitch="C4"]');
    expect(noteGroups[0]?.querySelector('[data-notehead-correct="true"]')).toBeTruthy();
    expect(noteGroups[1]?.querySelector('[data-notehead-target="true"]')).toBeNull();
  });

  it('SONG-NOTES-024: keeps the playhead visible when count-in clears note feedback', () => {
    const section = { id: 'verse', progression: '', noteEvents: [
      { id: 'c4', pitch: 60, start: 0, duration: 1, hand: 'right' as const },
    ] };
    const { container, rerender } = render(<SongStaffNotation
      song={{ bpm: 100, sections: [section] }}
      section={section}
      guided
      playedNotes={[60]}
      targetPitches={[60]}
      playbackFrame={songPlaybackFrameAt([
        { id: 'c4', pitch: 60, start: 0, duration: 600, sectionId: 'verse', chordIndex: 0 },
      ], 0)}
    />);
    expect(container.querySelector('[data-testid="notation-playhead"]')).toBeTruthy();
    rerender(<SongStaffNotation
      song={{ bpm: 100, sections: [section] }}
      section={section}
      guided
      playedNotes={[]}
      targetPitches={[60]}
      playbackFrame={songPlaybackFrameAt([
        { id: 'c4', pitch: 60, start: 0, duration: 600, sectionId: 'verse', chordIndex: 0 },
      ], 0)}
    />);
    expect(container.querySelector('[data-testid="notation-playhead"]')).toBeTruthy();
  });

  it('SONG-NOTES-019: shows a horizontal-scroll cue only when the score overflows', async () => {
    const { container } = render(<SongStaffNotation song={{ bpm: 100, sections: [] }} section={{ id: 'empty', progression: '', noteEvents: [] }} />);
    const surface = container.querySelector('[data-testid="song-staff-notation"]')!;
    vi.spyOn(surface, 'scrollWidth', 'get').mockReturnValue(1000);
    vi.spyOn(surface, 'clientWidth', 'get').mockReturnValue(600);
    fireEvent(window, new Event('resize'));
    expect(await screen.findByText('Scroll to see full score')).toBeTruthy();
  });

  it('does not infer phrase slurs from note count alone', () => {
    const { container } = render(<SongStaffNotation
      song={{ bpm: 100, sections: [] }}
      section={{ id: 'verse', progression: '', noteEvents: [
        { id: 'n1', pitch: 60, start: 0, duration: 1, hand: 'right' },
        { id: 'n2', pitch: 62, start: 1, duration: 1, hand: 'right' },
        { id: 'n3', pitch: 64, start: 2, duration: 1, hand: 'right' },
      ] }}
    />);
    expect(container.querySelector('[data-notation-slur]')).toBeNull();
  });

  it('SONG-NOTES-014: renders a source-authored slur relation as an engraved curve', () => {
    const draft: ScoreGraphDraft = { title: 'Slur', sections: [{ id: 'verse', name: 'Verse', notes: [
      { id: 'n1', pitch: 60, startTick: 0, durationTicks: 960, hand: 'right' },
      { id: 'n2', pitch: 62, startTick: 960, durationTicks: 960, hand: 'right' },
    ] }] };
    const plainScore = normalizeScoreDraft(draft);
    const slurredScore = normalizeScoreDraft({ ...draft, relations: [{ id: 'phrase-1', type: 'slur', noteIds: ['n1', 'n2'] }] });
    expect(plainScore.ok && slurredScore.ok).toBe(true);
    if (!plainScore.ok || !slurredScore.ok) return;
    const { container, rerender } = render(<SongStaffNotation
      song={{ bpm: 100, sections: [], score: plainScore.value }}
      section={{ id: 'verse', progression: '', noteEvents: [] }}
    />);
    const plainPathCount = container.querySelectorAll('[data-notation-renderer] svg path').length;
    rerender(<SongStaffNotation
      song={{ bpm: 100, sections: [], score: slurredScore.value }}
      section={{ id: 'verse', progression: '', noteEvents: [] }}
    />);
    expect(container.querySelector('[data-notation-slur]')).toBeTruthy();
    expect(container.querySelectorAll('[data-notation-renderer] svg path').length).toBeGreaterThan(plainPathCount);
  });
});

describe('SONG-SPOTIFY-008/009/010: Spotify playback controls', () => {
  it('SONG-SPOTIFY-025: hides idle playback text when connected without a track', async () => {
    const request = vi.fn(async (path: string) => path.endsWith('/connection') ? { connected: true } : { devices: [], playback: null });
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(screen.queryByText('No Spotify track is playing.')).toBeNull();
  });

  it('SONG-SPOTIFY-015: disconnected playback keeps muted controls visible and shows its hint on tap', async () => {
    const request = vi.fn(async () => ({ connected: false }));
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    const rewind = await screen.findByRole('button', { name: 'Rewind Spotify 5 seconds. Connect Spotify' });
    const play = screen.getByRole('button', { name: 'Play Autumn Leaves in Spotify. Connect Spotify' });
    expect((rewind as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true');
    expect((play as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(rewind);
    expect(await screen.findByText('Connect Spotify')).toBeTruthy();
    expect(screen.queryByText(/Spotify.*configured/i)).toBeNull();
  });

  it('SONG-SPOTIFY-015: signed-out playback stays disconnected without making Spotify requests', async () => {
    const request = vi.fn();
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" disconnected request={request} />);
    expect(await screen.findByRole('button', { name: 'Play Autumn Leaves in Spotify. Connect Spotify' })).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });

  it('SONG-SPOTIFY-017: restricted plans keep controls disabled and show the paid plan hint on tap', async () => {
    const request = vi.fn(async () => { throw new Error('Spotify playback is available for paid accounts.'); });
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    const play = await screen.findByRole('button', { name: 'Play Autumn Leaves in Spotify. Spotify playback requires a paid Breezy Piano plan' });
    expect((play as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true');
    const device = screen.getByRole('button', { name: 'Choose Spotify device. Spotify playback requires a paid Breezy Piano plan' });
    expect((device as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true');
    play.focus();
    expect((await screen.findByRole('tooltip')).textContent).toBe('Spotify playback requires a paid Breezy Piano plan');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('SONG-SPOTIFY-017: distinguishes Spotify Premium restrictions from Breezy Piano plans', async () => {
    const request = vi.fn(async () => { throw new Error('Spotify playback requires a Spotify Premium account.'); });
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    const play = await screen.findByRole('button', { name: 'Play Autumn Leaves in Spotify. Spotify playback requires Spotify Premium' });
    fireEvent.click(play);
    expect(await screen.findByText('Spotify playback requires Spotify Premium')).toBeTruthy();
  });

  it('SONG-SPOTIFY-017: Breezy Piano restrictions show all four disabled controls without requesting playback', async () => {
    const request = vi.fn();
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" breezyPlanRestricted request={request} />);

    for (const name of [
      'Choose Spotify device. Spotify playback requires a paid Breezy Piano plan',
      'Rewind Spotify 5 seconds. Spotify playback requires a paid Breezy Piano plan',
      'Play Autumn Leaves in Spotify. Spotify playback requires a paid Breezy Piano plan',
      'Advance Spotify 5 seconds. Spotify playback requires a paid Breezy Piano plan',
    ]) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true');
    }
    expect(request).not.toHaveBeenCalled();
  });

  it('SONG-SPOTIFY-011: an empty device list marks the device control red and shows its hint on tap', async () => {
    const request = vi.fn(async (path: string) => path.endsWith('/connection') ? { connected: true } : { devices: [], playback: null });
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    const device = await screen.findByRole('button', { name: 'Choose Spotify device' });
    expect(device.className).toMatch(/text-red/);
    fireEvent.click(device);
    expect(await screen.findByText(/No Spotify playback device is available/)).toBeTruthy();
  });

  it('SONG-SPOTIFY-022: a stale saved device warns but allows choosing an available replacement', async () => {
    window.localStorage.setItem('breezypiano.spotify.device', JSON.stringify({ id: 'missing-device', name: 'Old device' }));
    const request = vi.fn(async (path: string) => path.endsWith('/connection') ? { connected: true } : { devices: [{ id: 'replacement-device', name: 'Piano Mac', type: 'Computer', is_active: true }], playback: null });
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    const device = await screen.findByRole('button', { name: /Choose Spotify device/ });
    expect(device.getAttribute('aria-disabled')).not.toBe('true');
    fireEvent.click(device);
    expect(await screen.findByText('Your last Spotify device is unavailable. Choose another device.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Piano Mac · active' }));
    expect(JSON.parse(window.localStorage.getItem('breezypiano.spotify.device') ?? '{}').id).toBe('replacement-device');
    window.localStorage.removeItem('breezypiano.spotify.device');
  });

  it('SONG-SPOTIFY-011/019: rate limits color controls yellow and expose the warning on tap', async () => {
    const warning = 'Spotify is receiving too many requests. Wait a moment and try again.';
    const request = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/connection')) return { connected: true };
      if (!init) return { devices: [{ id: 'device-1', name: 'Piano Mac', type: 'Computer', is_active: true }], playback: null };
      throw new Error(warning);
    });
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    const play = await screen.findByRole('button', { name: 'Play Autumn Leaves in Spotify' });
    fireEvent.click(play);
    await screen.findByText(warning);
    expect(play.className).toMatch(/text-amber/);
  });

  it('SONG-SPOTIFY-011/019: playback failures color controls red and expose the error on tap', async () => {
    const failure = 'Spotify playback is temporarily unavailable. Try again.';
    const request = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/connection')) return { connected: true };
      if (!init) return { devices: [{ id: 'device-1', name: 'Piano Mac', type: 'Computer', is_active: true }], playback: null };
      throw new Error(failure);
    });
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    const play = await screen.findByRole('button', { name: 'Play Autumn Leaves in Spotify' });
    fireEvent.click(play);
    await screen.findByText(failure);
    expect(play.className).toMatch(/text-red/);
  });

  it('SONG-SPOTIFY-016: plays, pauses, seeks, and shows compact controls without a progress bar', async () => {
    let isPlaying = false;
    const request = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/connection')) return { connected: true };
      if (!init) return { devices: [{ id: 'device-1', name: 'Piano Mac', type: 'Computer', is_active: true }], playback: { is_playing: isPlaying, progress_ms: 10000, item: { uri: 'spotify:track:track-1', name: 'Autumn Leaves', duration_ms: 30000 } } };
      isPlaying = JSON.parse(typeof init.body === 'string' ? init.body : '') .action === 'play';
      return { ok: true };
    });
    const { container } = render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose Spotify device' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Piano Mac · active' }));
    expect(container.querySelector('svg.lucide-speaker')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose Spotify device' })).toBeTruthy();
    expect(screen.queryByRole('progressbar', { name: 'Spotify track progress' })).toBeNull();
    expect(screen.getByText(/Autumn Leaves · 0:10 \/ 0:30/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Refresh Spotify devices' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play Autumn Leaves in Spotify' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('/api/spotify/playback', expect.objectContaining({ method: 'POST', body: JSON.stringify({ action: 'play', deviceId: 'device-1', trackUrl: 'https://open.spotify.com/track/track-1' }) })));
    const pauseButton = await screen.findByRole('button', { name: 'Pause Spotify' });
    await waitFor(() => expect((pauseButton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(pauseButton);
    await waitFor(() => expect(request).toHaveBeenCalledWith('/api/spotify/playback', expect.objectContaining({ body: JSON.stringify({ action: 'pause', deviceId: 'device-1', trackUrl: 'https://open.spotify.com/track/track-1' }) })));
    fireEvent.click(screen.getByRole('button', { name: 'Rewind Spotify 5 seconds' }));
    await waitFor(() => {
      expect(request).toHaveBeenCalledWith('/api/spotify/playback', expect.objectContaining({ body: JSON.stringify({ action: 'seek', deviceId: 'device-1', positionMs: 5000 }) }));
    });
    const forwardButton = screen.getByRole('button', { name: 'Advance Spotify 5 seconds' });
    await waitFor(() => expect((forwardButton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(forwardButton);
    await waitFor(() => expect(request).toHaveBeenCalledWith('/api/spotify/playback', expect.objectContaining({ body: JSON.stringify({ action: 'seek', deviceId: 'device-1', positionMs: 15000 }) })));
  });

  it('SONG-SPOTIFY-013: plays this linked song instead of pausing another track', async () => {
    const request = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/connection')) return { connected: true };
      if (!init) return { devices: [{ id: 'device-1', name: 'Piano Mac', type: 'Computer', is_active: true }], playback: { is_playing: true, progress_ms: 10000, item: { uri: 'spotify:track:other', name: 'Other song', duration_ms: 30000 } } };
      return { ok: true };
    });
    render(<SpotifyTrackControls title="Autumn Leaves" trackUrl="https://open.spotify.com/track/track-1" request={request} />);
    const play = await screen.findByRole('button', { name: 'Play Autumn Leaves in Spotify' });
    fireEvent.click(play);
    await waitFor(() => expect(request).toHaveBeenCalledWith('/api/spotify/playback', expect.objectContaining({ method: 'POST', body: JSON.stringify({ action: 'play', deviceId: 'device-1', trackUrl: 'https://open.spotify.com/track/track-1' }) })));
  });
});

describe('SONG-SPOTIFY-002: Spotify track actions menu', () => {
  it('opens Spotify settings from the muted disconnected icon', () => {
    const onConnect = vi.fn();
    render(<SpotifyTrackMenu title="Autumn Leaves" hasTrack access="disconnected" onConnect={onConnect} onOpenApp={vi.fn()} onOpenWeb={vi.fn()} onAddTrack={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect Spotify' }));
    expect(onConnect).toHaveBeenCalledOnce();
  });

  it('shows the paid plan hint when the muted Spotify icon is tapped', async () => {
    render(<SpotifyTrackMenu title="Autumn Leaves" hasTrack access="breezy-plan-restricted" onOpenApp={vi.fn()} onOpenWeb={vi.fn()} onAddTrack={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Spotify playback requires a paid Breezy Piano plan' }));
    expect((await screen.findByRole('tooltip')).textContent).toBe('Spotify playback requires a paid Breezy Piano plan');
  });

  it('offers Spotify app and web actions from one Spotify icon', async () => {
    const openApp = vi.fn();
    const openWeb = vi.fn();
    render(<SpotifyTrackMenu title="Autumn Leaves" hasTrack onOpenApp={openApp} onOpenWeb={openWeb} onAddTrack={vi.fn()} />);

    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Spotify options for Autumn Leaves' }));
    const appAction = await screen.findByRole('menuitem', { name: 'Open in Spotify app' });
    expect(appAction.querySelector('svg')).toBeTruthy();
    fireEvent.click(appAction);
    expect(openApp).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Spotify options for Autumn Leaves' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Open in Spotify web player' }));
    expect(openWeb).toHaveBeenCalledOnce();
  });

  it('offers the in-app link prompt when a song has no Spotify URL', async () => {
    const addTrack = vi.fn();
    render(<SpotifyTrackMenu title="Autumn Leaves" hasTrack={false} onOpenApp={vi.fn()} onOpenWeb={vi.fn()} onAddTrack={addTrack} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add Spotify link for Autumn Leaves' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Add Spotify link' }));
    expect(addTrack).toHaveBeenCalledOnce();
  });
});

describe('SETTINGS-27: Spotify connection settings', () => {
  it('SETTINGS-53: hides messages when Spotify is not configured', async () => {
    const request = vi.fn(async () => { throw new Error('Spotify playback is not configured.'); });
    render(<SpotifyConnection request={request} />);
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(screen.queryByText(/Spotify.*configured/i)).toBeNull();
  });

  it('SPOTIFY-CONNECTION-007: shows callback failures with their support reference', async () => {
    window.history.replaceState({}, '', '/app?spotify=error&spotify_ref=event-123');
    const request = vi.fn(async () => ({ connected: false }));
    render(<SpotifyConnection request={request} />);

    expect(await screen.findByText('Spotify connection failed. Reference: event-123.')).toBeTruthy();
  });

  it('SPOTIFY-CONNECTION-007: shows when Spotify authorization is cancelled', async () => {
    window.history.replaceState({}, '', '/app?spotify=denied');
    const request = vi.fn(async () => ({ connected: false }));
    render(<SpotifyConnection request={request} />);

    expect(await screen.findByText('Spotify sign-in was cancelled.')).toBeTruthy();
  });

  it('SETTINGS-53: disconnects Spotify without routine status text', async () => {
    const request = vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'DELETE' ? { connected: false } : { connected: true });
    render(<SpotifyConnection request={request} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Spotify' }));
    await waitFor(() => expect(screen.queryByText('Spotify disconnected. Your song links are unchanged.')).toBeNull());
    expect(screen.queryByText('Spotify is connected.')).toBeNull();
    expect(screen.queryByText('Connect Spotify to control playback on your devices.')).toBeNull();
    expect(request).toHaveBeenCalledWith('/api/spotify/connection', { method: 'DELETE' });
  });
});
