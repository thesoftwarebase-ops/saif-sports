import type { MetadataRoute } from 'next'
import { getUi } from '@/data/site'

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const ui = await getUi()
  return {
    name: `${ui.app.name} — ${ui.dashboard.heading}`,
    short_name: ui.app.shortName,
    description: ui.app.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: '#0B1F4D',
    background_color: '#FFFFFF',
    icons: [
      { src: '/icons/saif-sports-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/saif-sports-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/saif-sports-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: ui.tabs.map((tab) => ({
      name: tab.label,
      url: tab.href,
      description: ui.dashboard.subheading,
    })),
  }
}
