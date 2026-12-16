import { env } from 'node:process';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import { defineConfig } from 'astro/config';
import { site } from './src/content/site.ts';

export default defineConfig({
  site: site.url,
  adapter: env.VERCEL === '1' ? vercel() : node({ mode: 'standalone' }),
  devToolbar: { enabled: false },
});
