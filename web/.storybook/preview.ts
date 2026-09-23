import type { Preview } from '@storybook/react-vite';
// @ts-expect-error Vite processes this global stylesheet import.
import '../app/globals.css';
// @ts-expect-error Vite processes this Storybook-only font setup.
import './preview.css';

const preview: Preview = {
  parameters: {
    a11y: { test: 'error' },
    layout: 'padded',
    backgrounds: { disable: true },
  },
};

export default preview;
