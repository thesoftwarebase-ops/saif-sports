import { getEnquiryPage, getUi } from '@/data/site'
import { EnquiryForm } from '@/components/enquiry/enquiry-form'
import { EnquirySide } from '@/components/enquiry/enquiry-side'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'
import { Reveal } from '@/components/ui/reveal'

// Public Enquiry page: socials + venue rail on the left, the saving form
// on the right. No closing CTA — form pages end in the form, per the brief.
// Rendered per request so DB-backed content and integration keys stay current.
export const dynamic = 'force-dynamic'

export default async function EnquiryPage() {
  const [page, ui, integrations] = await Promise.all([
    getEnquiryPage(),
    getUi(),
    import('@/lib/integrations.js')
      .then((module) => module.getIntegrationConfig())
      .catch(() => null),
  ])
  // Web3Forms access keys are public form keys by design. The browser sends
  // the owner ping so dynamic/server IPs do not hit Web3Forms' paid whitelist.
  const web3formsKey = integrations?.email?.accessKey ?? null

  return (
    <div data-public-page className="relative overflow-hidden">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_35%_at_50%_0%,rgba(31,58,147,0.4),transparent_70%),radial-gradient(30%_25%_at_90%_40%,rgba(37,99,235,0.12),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-5xl px-4 py-12 md:py-20">
        <Reveal>
          <SectionEyebrow>{page.eyebrow}</SectionEyebrow>
        </Reveal>
        <Reveal delayMs={80}>
          <h1 className="mt-3 max-w-2xl text-4xl font-extrabold leading-[1.05] tracking-tight text-white md:text-6xl">
            {page.heading}
          </h1>
        </Reveal>
        <Reveal delayMs={140}>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/60 md:text-lg">
            {page.subheading}
          </p>
        </Reveal>
        <Reveal delayMs={200}>
          <span
            aria-hidden
            className="mt-6 block h-[3px] w-28 rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400"
          />
        </Reveal>
        <div className="mt-10 grid gap-10 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-8">
          <div className="order-2 md:order-1">
            <div className="md:sticky md:top-32">
              <EnquirySide
                socialHeading={ui.footer.socialHeading}
                socials={ui.footer.socials}
                contactHeading={ui.footer.contactHeading}
                address={ui.footer.address}
                directionsLabel={ui.footer.directionsLabel}
              />
            </div>
          </div>
          <div className="order-1 md:order-2">
            <EnquiryForm copy={page.form} web3formsKey={web3formsKey} />
          </div>
        </div>
      </div>
    </div>
  )
}
