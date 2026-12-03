import { Mail, MapPin, Share2 } from 'lucide-react'
import { getEnquiryPage, getUi } from '@/data/site'
import {
  SiteConfigPills,
  SiteConfigProse,
  SiteConfigSection,
  SiteConfigShell,
} from '@/components/super-admin/site-config-shell'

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
      <div className="grid gap-5 lg:grid-cols-2">
        <SiteConfigSection title={copy.heroLabel}>
          <SiteConfigProse>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-red-200/60">{page.eyebrow}</p>
            <p className="text-2xl font-black tracking-tight text-white">{page.heading}</p>
            <p>{page.subheading}</p>
          </SiteConfigProse>
        </SiteConfigSection>

        <SiteConfigSection title={copy.formLabel}>
          <SiteConfigPills
            items={[
              page.form.nameLabel,
              page.form.emailLabel,
              page.form.phoneLabel,
              page.form.questionLabel,
              page.form.submitLabel,
            ]}
          />
          <div className="mt-3 rounded-2xl bg-black/20 p-3.5 ring-1 ring-white/[0.06]">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-emerald-200/60">
              {page.form.successHeading}
            </p>
            <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/50">{page.form.successBody}</p>
            <p className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-red-200/60">
              {page.form.failureHeading}
            </p>
            <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/45">{page.form.failureBody}</p>
          </div>
        </SiteConfigSection>
      </div>

      <SiteConfigSection title={copy.socialsLabel}>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl bg-black/20 p-4 ring-1 ring-white/[0.06]">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/30">{footer.socialHeading}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {footer.socials.map((social) => (
                <li
                  key={social.id}
                  className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-bold text-white/55 ring-1 ring-white/10"
                >
                  {social.label}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-black/20 p-4 ring-1 ring-white/[0.06]">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/30">{copy.addressLabel}</p>
            <p className="mt-2 inline-flex items-start gap-2 text-[12px] font-semibold leading-relaxed text-white/55">
              <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
              {footer.address}
            </p>
          </div>
        </div>
      </SiteConfigSection>
    </SiteConfigShell>
  )
}
