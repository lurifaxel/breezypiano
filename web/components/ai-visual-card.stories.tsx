import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';
import { AiVisualCard, AiVisualFeedbackContext } from './ai-visual-card';
import type { AiPracticeFeedback } from '@/lib/ai-practice';
import { chatVisualKey, chatVisualState } from '@/lib/ai-chat';
import { applyAppearanceTheme } from '@/lib/appearance-theme';
import type { AiVisual } from '@/lib/ai-visuals';

const chord: AiVisual = {
  type: 'chord',
  chord: 'C',
  description: 'Play C major as one relaxed shape.',
  benefit: 'It gives your hand a simple, familiar starting point.',
};

const warmup: AiVisual = {
  type: 'sequence',
  name: 'Five-finger warm-up',
  notes: [60, 62, 64, 65, 67, 65, 64, 62, 60].map((pitch, index) => ({
    pitch,
    start: index * 0.45,
    duration: 0.35,
  })),
  description: 'Walk up and back through five notes, one finger at a time.',
  benefit: 'It wakes up your fingers while keeping the rhythm easy to follow.',
};

const scale: AiVisual = {
  type: 'sequence',
  name: 'C major step pattern',
  notes: [60, 62, 64, 65, 67, 69, 71, 72].map((pitch, index) => ({
    pitch,
    start: index * 0.45,
    duration: 0.35,
  })),
  description: 'Climb through the C major scale with an even pulse.',
  benefit: 'It builds coordination and makes each next note feel predictable.',
};

const slowIntro: AiVisual = {
  type: 'sequence',
  bpm: 72,
  name: 'Slow, flowing intro',
  notes: [60, 64, 67, 64].map((pitch, index) => ({
    pitch,
    start: index,
    duration: 1.5,
  })),
  description: 'Keep the notes connected at a relaxed song tempo.',
  benefit: 'It helps your accompaniment feel flowing instead of rushed.',
};

const restoredPracticeMessage = JSON.parse(JSON.stringify({
  id: 'saved-message',
  visuals: [warmup],
  parts: [{ type: 'visual', visual: warmup }],
})) as { id: string; parts: Array<{ type: 'visual'; visual: AiVisual }> };
const restoredPracticeNotes = { [chatVisualKey(restoredPracticeMessage.id, 0)]: [60] };

const feedback = (
  kind: AiPracticeFeedback['kind'],
  text: string,
): AiPracticeFeedback => ({ kind, text, token: `${kind}-${text}` });

const meta = {
  title: 'AI Coach/Inline Practice',
  component: AiVisualCard,
  args: { visual: chord },
  parameters: { layout: 'padded', a11y: { test: 'error' } },
} satisfies Meta<typeof AiVisualCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ChordSuccess: Story = {
  render: () => (
    <AiVisualFeedbackContext.Provider
      value={
        new WeakMap([[chord, feedback('success', 'Nice! That chord landed.')]])
      }
    >
      <AiVisualCard visual={chord} />
    </AiVisualFeedbackContext.Provider>
  ),
};

export const PrimaryHighlightedKeys: Story = {
  render: () => <div data-app-shell><AiVisualCard visual={chord} userActiveNotes={[60, 61]} /></div>,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-active="true"]'), 'GLOBAL-KEYBOARD-017: held AI keys retain primary highlights').toHaveLength(2);
  },
};

export const MessageHoverDoesNotHoverKeyboard: Story = {
  render: () => <div data-testid="assistant-message" className="group max-w-2xl rounded-xl bg-white/5 p-4"><p data-testid="message-copy">Try this C major chord.</p><AiVisualCard visual={chord} /></div>,
  play: async ({ canvasElement }) => {
    const message = canvasElement.querySelector<HTMLElement>('[data-testid="assistant-message"]');
    const label = canvasElement.querySelector<HTMLElement>('[data-midi="60"] small');
    await expect(message).not.toBeNull();
    await expect(label).not.toBeNull();
    const initialColor = getComputedStyle(label!).color;
    await userEvent.hover(canvasElement.querySelector<HTMLElement>('[data-testid="message-copy"]')!);
    await new Promise((resolve) => window.setTimeout(resolve, 200));
    await expect(getComputedStyle(label!).color, 'GLOBAL-KEYBOARD-016: hovering the AI message alone must not emphasize a piano label').toBe(initialColor);
    await expect(label!.parentElement).toHaveClass('group/piano-key');
    await expect(label!).toHaveClass('group-hover/piano-key:text-stone-700');
  },
};

export const TouchPlaybackControls: Story = {
  render: () => <div data-app-shell className="space-y-4"><AiVisualCard visual={chord} /><AiVisualCard visual={warmup} /></div>,
};

export const InlinePianosHaveNoBackground: Story = {
  render: () => <div data-app-shell className="space-y-4"><AiVisualCard visual={chord} /><AiVisualCard visual={warmup} /></div>,
  play: async ({ canvasElement }) => {
    const keyboards = canvasElement.querySelectorAll<HTMLElement>('[aria-label$="AI keyboard"], [aria-label="AI sequence keyboard"]');
    await expect(keyboards).toHaveLength(2);
    for (const keyboard of keyboards) {
      await expect(getComputedStyle(keyboard).backgroundColor, 'AI-CHAT-179: inline AI pianos have no background fill').toBe('rgba(0, 0, 0, 0)');
      await expect(keyboard, 'AI-CHAT-180: inline AI pianos disable their shadow').toHaveClass('shadow-none');
      await expect(getComputedStyle(keyboard).boxShadow, 'AI-CHAT-180: inline AI pianos have no visible shadow').not.toContain('22px 55px');
    }
    const sequence = canvasElement.querySelector<HTMLElement>('[data-testid="ai-sequence-visual"]');
    await expect(sequence?.className, 'AI-CHAT-179: inline AI piano examples have no card background or border').not.toMatch(/bg-|border|rounded-xl/);
    const chordPlay = canvasElement.querySelector<HTMLElement>('[data-testid="ai-chord-visual"] button');
    const sequencePlay = sequence?.querySelector<HTMLElement>('button');
    await expect(chordPlay && getComputedStyle(chordPlay).opacity, 'AI-CHAT-182: chord controls start hidden').toBe('0');
    await expect(sequencePlay && getComputedStyle(sequencePlay).opacity, 'AI-CHAT-182: sequence controls start hidden').toBe('0');
    await expect(chordPlay, 'AI-CHAT-182: chord controls appear on piano hover').toHaveClass('group-hover/ai-visual:opacity-100');
    await expect(chordPlay, 'AI-CHAT-182: chord controls appear on keyboard focus').toHaveClass('focus-visible:opacity-100');
    await expect(sequencePlay, 'AI-CHAT-182: sequence controls appear on piano hover').toHaveClass('group-hover/ai-visual:opacity-100');
    await expect(sequencePlay, 'AI-CHAT-182: sequence controls appear on keyboard focus').toHaveClass('focus-visible:opacity-100');
    await userEvent.tab();
    await expect(document.activeElement, 'AI-CHAT-182: keyboard navigation reaches the hidden chord control').toBe(chordPlay);
  },
};

export const SequenceNearMiss: Story = {
  render: () => (
    <AiVisualFeedbackContext.Provider
      value={new WeakMap([[warmup, feedback('near', 'Almost. Try adding E.')]])}
    >
      <AiVisualCard visual={warmup} />
    </AiVisualFeedbackContext.Provider>
  ),
};

export const SlowTempoSequence: Story = {
  render: () => <AiVisualCard visual={slowIntro} />,
};

export const UserPlayingSequence: Story = {
  render: () => <AiVisualCard
    visual={restoredPracticeMessage.parts[0]!.visual}
    userActiveNotes={chatVisualState(restoredPracticeNotes, restoredPracticeMessage.id, 0) ?? []}
  />,
};

export const FailedAttemptCleared: Story = {
  render: () => (
    <AiVisualFeedbackContext.Provider
      value={
        new WeakMap([
          [warmup, feedback('near', 'Start with C and follow the keys.')],
        ])
      }
    >
      <AiVisualCard visual={warmup} />
    </AiVisualFeedbackContext.Provider>
  ),
};

export const MultipleExercisesWithFeedback: Story = {
  render: () => {
    const feedbackByVisual = new WeakMap([
      [
        warmup,
        feedback('success', 'Great run! You played the whole exercise.'),
      ],
      [
        scale,
        feedback(
          'progress',
          'Nice start. You have 4 notes in a row. Next, try G.',
        ),
      ],
    ]);
    return (
      <div className="max-w-3xl space-y-4">
        <p className="text-base text-foreground">
          Here are two ways to warm up. Try the first one, then stretch into the
          scale.
        </p>
        <AiVisualFeedbackContext.Provider value={feedbackByVisual}>
          <AiVisualCard visual={warmup} />
          <AiVisualCard visual={scale} />
        </AiVisualFeedbackContext.Provider>
      </div>
    );
  },
};

export const ConversationAfterPractice: Story = {
  beforeEach: () => {
    applyAppearanceTheme(document, 'dark');
    return () => applyAppearanceTheme(document, 'light');
  },
  render: () => (
    <div data-app-shell className="mx-auto flex max-w-2xl flex-col gap-3 rounded-2xl border border-white/10 bg-zinc-950 p-4 text-sm text-foreground">
      <div
        data-testid="chat-message"
        className="ml-auto w-fit max-w-[85%] rounded-xl bg-sky-300/15 px-4 py-3 text-foreground shadow-lg shadow-sky-950/20"
      >
        Can you give me a gentle warm-up for my right hand?
      </div>
      <div
        data-testid="chat-message"
        className="mr-auto max-w-full text-foreground"
      >
        Absolutely. Start with this relaxed C major shape, then play it back
        slowly.
      </div>
      <AiVisualFeedbackContext.Provider
        value={
          new WeakMap([
            [chord, feedback('success', 'Nice! That chord landed.')],
          ])
        }
      >
        <AiVisualCard visual={chord} />
      </AiVisualFeedbackContext.Provider>
      <div
        data-testid="chat-message"
        className="ml-auto w-fit max-w-[85%] rounded-xl bg-sky-300/15 px-4 py-3 text-foreground shadow-lg shadow-sky-950/20"
      >
        That felt good. Can I try something a little harder?
      </div>
      <div
        data-testid="chat-message"
        className="mr-auto max-w-full text-foreground"
      >
        Yes. Try this five-finger pattern next, keeping each note even.
      </div>
      <div
        data-testid="chat-message"
        className="ml-auto w-fit max-w-[85%] rounded-xl bg-sky-300/15 px-4 py-3 text-foreground shadow-lg shadow-sky-950/20"
      >
        I missed the last note. I will try it again more slowly.
      </div>
    </div>
  ),
};
