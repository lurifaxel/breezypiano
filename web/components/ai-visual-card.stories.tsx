import type { Meta, StoryObj } from '@storybook/react-vite';
import { AiVisualCard, AiVisualFeedbackContext } from './ai-visual-card';
import type { AiPracticeFeedback } from '@/lib/ai-practice';
import { chatVisualKey, chatVisualState } from '@/lib/ai-chat';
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
  render: () => (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 rounded-2xl border border-white/10 bg-zinc-950 p-4 text-sm text-foreground">
      <div
        data-testid="chat-message"
        className="ml-auto w-fit max-w-[85%] rounded-xl bg-teal-300/15 px-4 py-3 text-teal-50"
      >
        Can you give me a gentle warm-up for my right hand?
      </div>
      <div
        data-testid="chat-message"
        className="mr-auto max-w-full rounded-xl bg-white/5 px-4 py-3"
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
        className="ml-auto w-fit max-w-[85%] rounded-xl bg-teal-300/15 px-4 py-3 text-teal-50"
      >
        That felt good. Can I try something a little harder?
      </div>
      <div
        data-testid="chat-message"
        className="mr-auto max-w-full rounded-xl bg-white/5 px-4 py-3"
      >
        Yes. Try this five-finger pattern next, keeping each note even.
      </div>
      <div
        data-testid="chat-message"
        className="ml-auto w-fit max-w-[85%] rounded-xl bg-teal-300/15 px-4 py-3 text-teal-50"
      >
        I missed the last note. I will try it again more slowly.
      </div>
    </div>
  ),
};
