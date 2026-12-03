import { getSettings, getUi } from '@/data/site'
import { NavbarConfigEditor } from '@/components/super-admin/navbar-config-editor'

export const dynamic = 'force-dynamic'

export default async function SiteConfigNavbarPage() {
  const [ui, settings] = await Promise.all([getUi(), getSettings()])
  const copy = ui.staff.siteConfig
  const nav = ui.navigation

  return (
    <NavbarConfigEditor
      initial={{
        venueName: settings.venueName,
        venueArea: settings.venueArea,
        logoUrl: settings.logoUrl || '/saif-sports-logo.png',
        links: nav.links,
        loginLabel: nav.loginLabel,
        dashboardLabel: nav.dashboardLabel,
        menuOpenLabel: nav.menuOpenLabel,
        menuCloseLabel: nav.menuCloseLabel,
        skipLabel: nav.skipLabel,
        publicPagesLabel: nav.publicPagesLabel,
        primaryLabel: nav.primaryLabel,
        installTitle: ui.install.title,
        installCaption: ui.install.caption,
      }}
      routes={[
        { href: '/', label: copy.homeLabel },
        { href: '/about', label: copy.aboutLabel },
        { href: '/enquiry', label: copy.enquiryLabel },
        { href: '/events', label: copy.eventsLabel },
      ]}
      copy={copy}
    />
  )
}
