import { getSettings, getUi } from '@/data/site'
import { FooterConfigEditor } from '@/components/super-admin/footer-config-editor'

export const dynamic = 'force-dynamic'

export default async function SiteConfigFooterPage() {
  const [ui, settings] = await Promise.all([getUi(), getSettings()])
  const copy = ui.staff.siteConfig
  const footer = ui.footer

  return (
    <FooterConfigEditor
      initial={{
        venueName: settings.venueName,
        venueArea: settings.venueArea,
        logoUrl: settings.logoUrl || '/saif-sports-logo.png',
        links: ui.navigation.links,
        linksHeading: footer.linksHeading,
        contactHeading: footer.contactHeading,
        socialHeading: footer.socialHeading,
        directionsLabel: footer.directionsLabel,
        rightsLabel: footer.rightsLabel,
        address: footer.address,
        socials: footer.socials,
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
