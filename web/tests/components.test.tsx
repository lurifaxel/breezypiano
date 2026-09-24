import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AiVisualCard,
  AiVisualFeedbackContext,
} from '../components/ai-visual-card';
import { PianoKeyboard } from '../components/piano-keyboard';
import { SongNoteTimeline } from '../components/song-note-timeline';
import { PracticeActivitySetting } from '../components/practice-activity-setting';
import { Button } from '../components/ui/button';

afterEach(() => cleanup());

describe('SETTINGS-50: local AI activity context setting', () => {
  it('exposes its enabled state and reports a toggle', () => {
    const onEnabledChange = vi.fn();
    render(<PracticeActivitySetting enabled onEnabledChange={onEnabledChange} />);
    const setting = screen.getByRole('switch', { name: 'Include activity summary in AI context' });
    expect(setting.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(setting);
    expect(onEnabledChange.mock.calls[0]?.[0]).toBe(false);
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
});
