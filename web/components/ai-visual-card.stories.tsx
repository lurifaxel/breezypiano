import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { AiVisualCard, AiVisualFeedbackContext } from './ai-visual-card';
import type { AiPracticeFeedback } from '@/lib/ai-practice';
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
  notes: [60, 62, 64, 65, 67, 65, 64, 62, 60].map((pitch, index) => ({ pitch, start: index * 0.45, duration: 0.35 })),
  description: 'Walk up and back through five notes, one finger at a time.',
  benefit: 'It wakes up your fingers while keeping the rhythm easy to follow.',
};

const scale: AiVisual = {
  type: 'sequence',
  name: 'C major step pattern',
  notes: [60, 62, 64, 65, 67, 69, 71, 72].map((pitch, index) => ({ pitch, start: index * 0.45, duration: 0.35 })),
  description: 'Climb through the C major scale with an even pulse.',
  benefit: 'It builds coordination and makes each next note feel predictable.',
};

const feedback = (kind: AiPracticeFeedback['kind'], text: string): AiPracticeFeedback => ({ kind, text, token: `${kind}-${text}` });

const meta = {
  title: 'AI Coach/Inline Practice',
  component: AiVisualCard,
  args: { visual: chord },
  parameters: { layout: 'padded', a11y: { test: 'error' } },
} satisfies Meta<typeof AiVisualCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ChordSuccess: Story = {
  play: async ({ canvasElement }) => {
    if (!canvasElement.querySelector('[data-testid="ai-visual-feedback"]')) throw new Error('Expected chord feedback');
    await expect(canvasElement).not.toHaveTextContent(/music theory/i);
  },
  render: () => <AiVisualFeedbackContext.Provider value={new WeakMap([[chord, feedback('success', 'Nice! That chord landed.')]])}><AiVisualCard visual={chord} /></AiVisualFeedbackContext.Provider>,
};

export const SequenceNearMiss: Story = {
  play: async ({ canvasElement }) => {
    if (!canvasElement.querySelector('[data-testid="ai-visual-feedback"]')) throw new Error('Expected sequence feedback');
  },
  render: () => <AiVisualFeedbackContext.Provider value={new WeakMap([[warmup, feedback('near', 'Almost. Try adding E.')]])}><AiVisualCard visual={warmup} /></AiVisualFeedbackContext.Provider>,
};

export const UserPlayingSequence: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-active="true"]')).toHaveLength(1);
  },
  render: () => <AiVisualCard visual={warmup} userActiveNotes={[60]} />,
};

export const FailedAttemptCleared: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-active="true"]')).toHaveLength(0);
    await expect(canvasElement).toHaveTextContent('Start with C and follow the keys.');
  },
  render: () => <AiVisualFeedbackContext.Provider value={new WeakMap([[warmup, feedback('near', 'Start with C and follow the keys.')]])}><AiVisualCard visual={warmup} /></AiVisualFeedbackContext.Provider>,
};

export const MultipleExercisesWithFeedback: Story = {
  play: async ({ canvasElement }) => {
    if (canvasElement.querySelectorAll('[data-testid="ai-visual-feedback"]').length !== 2) throw new Error('Expected feedback on both exercises');
  },
  render: () => {
    const feedbackByVisual = new WeakMap([
      [warmup, feedback('success', 'Great run! You played the whole exercise.')],
      [scale, feedback('progress', 'Nice start. You have 4 notes in a row. Next, try G.')],
    ]);
    return <div className="max-w-3xl space-y-4"><p className="text-base text-foreground">Here are two ways to warm up. Try the first one, then stretch into the scale.</p><AiVisualFeedbackContext.Provider value={feedbackByVisual}><AiVisualCard visual={warmup} /><AiVisualCard visual={scale} /></AiVisualFeedbackContext.Provider></div>;
  },
};
