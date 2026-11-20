import NextBundleAnalyzer from '@next/bundle-analyzer'

const withBundleAnalyzer = NextBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
})

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Standalone output: the Dockerfile runner copies .next/standalone.
  output: 'standalone',

  // Never do runtime image optimization on the Node server (STACK §2, §6).
  // Phase 1: ImageKit transforms at the CDN edge. Phase 2: Caddy serves
  // pre-optimized files with `unoptimized: true`.
  images: process.env.MEDIA_PROVIDER === 'local'
    ? { unoptimized: true }
    : {
        remotePatterns: [
          {
            protocol: 'https',
            hostname: process.env.IMAGEKIT_URL_ENDPOINT
              ? new URL(process.env.IMAGEKIT_URL_ENDPOINT).hostname
              : 'ik.imagekit.io',
          },
        ],
        // Required in Next.js 16 if optimization is ever enabled.
        qualities: [25, 50, 75, 100],
      },

  experimental: {
    // Still experimental in Next.js 16. lucide-react is optimized
    // by default; add any other large library here.
    optimizePackageImports: ['lucide-react'],
  },

  // Security headers are finalized by Caddy (STACK §10). These are a fallback
  // for running the app directly (dev / standalone without Caddy).
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        ],
      },
    ]
  },
}

export default withBundleAnalyzer(nextConfig)
