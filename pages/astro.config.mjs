import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://christophbe.github.io',
  base: '/loopback',
  trailingSlash: 'always',
  integrations: [react(), sitemap()],
})
