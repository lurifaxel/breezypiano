import type { Preview } from '@storybook/react-vite';
import '../app/globals.css';
import './preview.css';

const preview: Preview = {
  parameters: {
    a11y: { test: 'error' },
    layout: 'padded',
    backgrounds: { disable: true },
  },
};

export default preview;
