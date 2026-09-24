import type { Meta, StoryObj } from '@storybook/react-vite';
import { PracticeActivitySetting } from './practice-activity-setting';

const meta = {
  title: 'Settings/Practice Activity',
  component: PracticeActivitySetting,
  parameters: { a11y: { test: 'error' } },
  decorators: [(StoryComponent) => <main className="min-h-64 bg-background p-8 text-foreground"><section className="mx-auto max-w-3xl rounded-xl border border-white/8 bg-card/80 p-6 shadow-xl"><h1 className="mb-5 text-xl font-medium">AI settings</h1><StoryComponent /></section></main>],
} satisfies Meta<typeof PracticeActivitySetting>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EnabledByDefault: Story = { args: { enabled: true, onEnabledChange: () => {} } };
export const DisabledForTesting: Story = { args: { enabled: false, onEnabledChange: () => {} } };
