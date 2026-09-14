import type { Preview } from '@storybook/react-vite';
// @ts-expect-error Vite processes this global stylesheet import.
import '../app/globals.css';

const preview: Preview = {
  parameters: {
    a11y: { test: 'error' },
    layout: 'centered',
    backgrounds: { disable: true },
  },
};

export default preview;
