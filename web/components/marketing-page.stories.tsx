import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { MarketingPage } from './marketing-page';

const meta = {
  title: 'Marketing/Landing page',
  component: MarketingPage,
  args: { appHref: '/app?auth=1' },
  parameters: { layout: 'fullscreen', a11y: { test: 'error' } },
} satisfies Meta<typeof MarketingPage>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Find yourway to play.',
    );
    await expect(
      canvas.getByRole('img', { name: /Illustration of a C major chord/ }),
    ).toBeVisible();
    for (const link of canvas.getAllByRole('link', { name: 'Get started' })) {
      await expect(link).toHaveAttribute('href', '/app?auth=1');
    }
    await expect(
      canvas.getByRole('link', { name: 'See plans' }),
    ).toHaveAttribute('href', '#plans');
  },
};
