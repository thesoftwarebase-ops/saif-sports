import { Mail, Share2 } from 'lucide-react'
import { getEnquiryPage, getUi } from '@/data/site'
import { EnquiryConfigEditor } from '@/components/super-admin/enquiry-config-editor'
import { SiteConfigShell } from '@/components/super-admin/site-config-shell'

export const dynamic = 'force-dynamic'

export default async function SiteConfigEnquiryPage() {
  const [ui, page] = await Promise.all([getUi(), getEnquiryPage()])
  const copy = ui.staff.siteConfig
  const footer = ui.footer

  return (
    <SiteConfigShell
      icon={Mail}
      eyebrow={copy.publicPageTypeLabel}
      title={copy.enquiryLabel}
      body={copy.enquiryBody}
      backLabel={copy.backLabel}
      liveHref="/enquiry"
      liveLabel={copy.livePageLabel}
      snapshotLabel={copy.snapshotLabel}
      stats={[
        { label: copy.fieldsLabel, value: '4', icon: Mail },
        { label: copy.socialsLabel, value: String(footer.socials.length), icon: Share2 },
      ]}
    >
      <EnquiryConfigEditor
        initial={page}
        rail={{
          socialHeading: footer.socialHeading,
          socials: footer.socials,
          contactHeading: footer.contactHeading,
          address: footer.address,
          directionsLabel: footer.directionsLabel,
        }}
        copy={copy}
      />
    </SiteConfigShell>
  )
}
