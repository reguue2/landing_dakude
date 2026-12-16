import node from '@astrojs/node';
import { defineConfig } from 'astro/config';
import { site } from './src/content/site.ts';

export default defineConfig({
  site: site.url,
  adapter: node({ mode: 'standalone' }),
  devToolbar: { enabled: false },
});
