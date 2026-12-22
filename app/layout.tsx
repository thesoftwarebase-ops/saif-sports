import type { Metadata, Viewport } from 'next'
import { Suspense } from 'react'
import localFont from 'next/font/local'
import './globals.css'
import { Navbar } from '@/components/nav/navbar'
import { Footer } from '@/components/nav/footer'
import { BottomNav } from '@/components/nav/bottom-nav'
import { AppTopBar } from '@/components/nav/app-topbar'
import { StaffChrome, StaffSidebar } from '@/components/nav/staff-chrome'
import { DashboardSidebar } from '@/components/nav/dashboard-sidebar'
import { RouteLoader } from '@/components/nav/route-loader'
import { Toaster } from '@/components/ui/toaster'
import { SessionGuard } from '@/components/lib/session-guard'
import { getSettings, getUi } from '@/data/site'

// Self-hosted Plus Jakarta Sans (variable, latin): committed under
// public/fonts so the brand type renders with zero network — online,
// offline, installed PWA, everywhere. No Google Fonts fetch at
// build time or runtime.
const jakarta = localFont({
  src: '../public/fonts/plus-jakarta-sans-latin-variable.woff2',
  variable: '--font-plus-jakarta',
  display: 'swap',
})

export async function generateMetadata(): Promise<Metadata> {
  const [settings, ui] = await Promise.all([getSettings(), getUi()])
  return {
    title: {
      default: `${ui.app.name} — ${ui.dashboard.heading}`,
      template: `%s · ${ui.app.name}`,
    },
    description: ui.app.description,
    applicationName: ui.app.name,
    manifest: '/manifest.webmanifest',
    icons: {
      icon: [
        { url: '/icons/saif-sports-192.png', sizes: '192x192', type: 'image/png' },
        { url: '/icons/saif-sports-512.png', sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: '/apple-touch-icon-saif-sports.png', sizes: '180x180', type: 'image/png' }],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: ui.app.shortName,
    },
    other: { 'venue-area': settings.venueArea },
  }
}

export const viewport: Viewport = {
  themeColor: '#0B1F4D',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [settings, ui] = await Promise.all([getSettings(), getUi()])
  // Chrome visibility lives inside each component (pathname guards), so
  // client navigations swap instantly. The layout always mounts everything —
  // conditional mounting here would go stale on client-side transitions.
  return (
    <html lang="en" data-theme="light" className={jakarta.variable} suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before first paint. Light is the default;
            only an explicit dark choice removes the attribute. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem('saif-theme')==='dark'){document.documentElement.removeAttribute('data-theme');}else{document.documentElement.setAttribute('data-theme','light');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-dvh bg-canvas font-sans text-white antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-navy focus:px-4 focus:py-2 focus:text-white"
        >
          {ui.navigation.skipLabel}
        </a>
        <Navbar
          brandName={settings.venueName}
          brandLogo={settings.logoUrl || '/saif-sports-logo.png'}
          links={ui.navigation.links}
          ctaHref="/register"
          ctaLabel={ui.navigation.loginLabel}
          dashboardHref="/dashboard"
          dashboardLabel={ui.navigation.dashboardLabel}
          menuOpenLabel={ui.navigation.menuOpenLabel}
          menuCloseLabel={ui.navigation.menuCloseLabel}
          publicPagesLabel={ui.navigation.publicPagesLabel}
          installTitle={ui.install.title}
          installCaption={ui.install.caption}
        />
        <div className="md:flex md:items-start">
          <DashboardSidebar
            tabs={ui.tabs}
            logoutLabel={ui.dashboard.logoutLabel}
            logoutToastTitle={ui.dashboard.logoutToastTitle}
            logoutToastBody={ui.dashboard.logoutToastBody}
          />
          <StaffSidebar
            tabs={ui.staffTabs}
            copy={{
              title: ui.staff.title,
              menuOpenLabel: ui.staff.menuOpenLabel,
              menuCloseLabel: ui.staff.menuCloseLabel,
              drawerLabel: ui.staff.drawerLabel,
              roleAdminLabel: ui.staff.roleAdminLabel,
              roleSuperAdminLabel: ui.staff.roleSuperAdminLabel,
              roleMainSuperAdminLabel: ui.staff.roleMainSuperAdminLabel,
              logoutLabel: ui.staff.logoutLabel,
              logoutToastTitle: ui.staff.logoutToastTitle,
              logoutToastBody: ui.staff.logoutToastBody,
            }}
          />
          <main id="main" className="min-w-0 flex-1 pb-20 md:pb-0">
            <AppTopBar
              copy={{
                refreshLabel: ui.dashboard.refreshLabel,
                doneTitle: ui.dashboard.refreshDoneTitle,
                doneBody: ui.dashboard.refreshDoneBody,
                failedTitle: ui.dashboard.refreshFailedTitle,
                failedBody: ui.dashboard.refreshFailedBody,
              }}
            />
            <StaffChrome
              tabs={ui.staffTabs}
              copy={{
                title: ui.staff.title,
                menuOpenLabel: ui.staff.menuOpenLabel,
                menuCloseLabel: ui.staff.menuCloseLabel,
                drawerLabel: ui.staff.drawerLabel,
                roleAdminLabel: ui.staff.roleAdminLabel,
                roleSuperAdminLabel: ui.staff.roleSuperAdminLabel,
                roleMainSuperAdminLabel: ui.staff.roleMainSuperAdminLabel,
                logoutLabel: ui.staff.logoutLabel,
                logoutToastTitle: ui.staff.logoutToastTitle,
                logoutToastBody: ui.staff.logoutToastBody,
              }}
            />
            {children}
          </main>
        </div>
        <Footer
          brandName={settings.venueName}
          brandLogo={settings.logoUrl || '/saif-sports-logo.png'}
          area={settings.venueArea}
          links={ui.navigation.links}
          linksHeading={ui.footer.linksHeading}
          contactHeading={ui.footer.contactHeading}
          socialHeading={ui.footer.socialHeading}
          directionsLabel={ui.footer.directionsLabel}
          rightsLabel={ui.footer.rightsLabel}
          address={ui.footer.address}
          socials={ui.footer.socials}
        />
        <BottomNav tabs={ui.tabs} label={ui.navigation.primaryLabel} />
        {/* The route loader for every page transition. It reads the URL
            only - it never fetches - so it sits in its own Suspense
            boundary and cannot hold a page back. */}
        <Suspense fallback={null}>
          <RouteLoader label={ui.app.loadingLabel} brandName={settings.venueName} />
        </Suspense>
        <Toaster />
        <SessionGuard />
      </body>
    </html>
  )
}
