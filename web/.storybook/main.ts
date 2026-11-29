import type { StorybookConfig } from '@storybook/react-vite';
import tailwindcss from '@tailwindcss/vite';

const config: StorybookConfig = {
  stories: ['../components/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-mcp'],
  framework: '@storybook/react-vite',
  features: { componentsManifest: true },
  viteFinal: async (config) => {
    const plugins = (config.plugins ?? []).filter((plugin) => {
      const name =
        plugin &&
        typeof plugin === 'object' &&
        !Array.isArray(plugin) &&
        'name' in plugin
          ? String(plugin.name ?? '')
          : '';
      return name.startsWith('storybook');
    });
    return {
      ...config,
      define: { ...config.define, process: { env: {} } },
      plugins: [...plugins, tailwindcss()],
      resolve: {
        ...config.resolve,
        alias: {
          '@': new URL('..', import.meta.url).pathname,
          'next/image': 'vinext/shims/image',
          'next/link': 'vinext/shims/link',
        },
      },
    };
  },
};

export default config;
