import { MapPin, PanelBottom, Share2 } from 'lucide-react'
import { getSettings, getUi } from '@/data/site'
import {
  SiteConfigPills,
  SiteConfigProse,
  SiteConfigRows,
  SiteConfigSection,
  SiteConfigShell,
} from '@/components/super-admin/site-config-shell'

export const dynamic = 'force-dynamic'

export default async function SiteConfigFooterPage() {
  const [ui, settings] = await Promise.all([getUi(), getSettings()])
  const copy = ui.staff.siteConfig
  const footer = ui.footer

  return (
    <SiteConfigShell
      icon={PanelBottom}
      eyebrow={copy.chromeTypeLabel}
      title={copy.footerLabel}
      body={copy.footerBody}
      backLabel={copy.backLabel}
      liveHref="/"
      liveLabel={copy.livePageLabel}
      snapshotLabel={copy.snapshotLabel}
      stats={[
        { label: copy.socialsLabel, value: String(footer.socials.length), icon: Share2 },
        { label: copy.linksLabel, value: String(ui.navigation.links.length), icon: PanelBottom },
      ]}
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <SiteConfigSection title={copy.brandLabel}>
          <SiteConfigProse>
            <p className="text-2xl font-black tracking-tight text-white">{settings.venueName}</p>
            <p>{settings.venueArea}</p>
          </SiteConfigProse>
        </SiteConfigSection>

        <SiteConfigSection title={copy.headingsLabel}>
          <SiteConfigPills
            items={[
              footer.linksHeading,
              footer.contactHeading,
              footer.socialHeading,
              footer.directionsLabel,
              footer.rightsLabel,
            ]}
          />
        </SiteConfigSection>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SiteConfigSection title={copy.addressLabel}>
          <p className="inline-flex items-start gap-2 text-[13px] font-semibold leading-relaxed text-white/60">
            <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
            {footer.address}
          </p>
          <p className="mt-2 text-[11px] font-bold text-white/30">{footer.directionsLabel}</p>
        </SiteConfigSection>

        <SiteConfigSection title={copy.publicLinksLabel}>
          <SiteConfigRows items={ui.navigation.links.map((link) => [link.label, link.href])} />
        </SiteConfigSection>
      </div>

      <SiteConfigSection title={copy.socialsLabel}>
        <SiteConfigRows items={footer.socials.map((social) => [social.label, social.href])} />
      </SiteConfigSection>
    </SiteConfigShell>
  )
}
