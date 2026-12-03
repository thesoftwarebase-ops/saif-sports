import { Info, MessageCircle, Play } from 'lucide-react'
import { getAboutHero, getUi } from '@/data/site'
import {
  SiteConfigPills,
  SiteConfigProse,
  SiteConfigSection,
  SiteConfigShell,
} from '@/components/super-admin/site-config-shell'

export const dynamic = 'force-dynamic'

export default async function SiteConfigAboutPage() {
  const [ui, about] = await Promise.all([getUi(), getAboutHero()])
  const copy = ui.staff.siteConfig
  const { hero, video, owner, faq, closer } = about

  return (
    <SiteConfigShell
      icon={Info}
      eyebrow={copy.publicPageTypeLabel}
      title={copy.aboutLabel}
      body={copy.aboutBody}
      backLabel={copy.backLabel}
      liveHref="/about"
      liveLabel={copy.livePageLabel}
      snapshotLabel={copy.snapshotLabel}
      stats={[
        { label: copy.slidesLabel, value: String(hero.slides.length), icon: Info },
        { label: copy.faqsLabel, value: String(faq.items.length), icon: MessageCircle },
        { label: copy.videoLabel, value: String(video.points.length), icon: Play },
      ]}
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <SiteConfigSection title={copy.heroLabel}>
          <SiteConfigProse>
            <p className="text-2xl font-black tracking-tight text-white">
              {hero.pre} <span className="text-amber-200">{hero.post}</span>
            </p>
            <p>{hero.subheading}</p>
          </SiteConfigProse>
          <div className="mt-4">
            <SiteConfigPills items={hero.slides.map((slide) => slide.caption)} />
          </div>
        </SiteConfigSection>

        <SiteConfigSection title={copy.videoLabel}>
          <p className="text-xl font-black tracking-tight text-white">{video.heading}</p>
          <p className="mt-1 text-[13px] font-semibold leading-relaxed text-white/55">{video.body}</p>
          <div className="mt-3">
            <SiteConfigPills items={video.points} />
          </div>
          <p className="mt-3 break-all rounded-xl bg-black/20 px-3 py-2 text-[10px] font-semibold text-white/30 ring-1 ring-white/[0.06]">
            {video.video.src}
          </p>
        </SiteConfigSection>
      </div>

      <SiteConfigSection title={copy.ownerLabel}>
        <div className="rounded-2xl bg-black/20 p-4 ring-1 ring-white/[0.06]">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber-200/60">{owner.eyebrow}</p>
          <blockquote className="mt-2 text-[15px] font-semibold leading-relaxed text-white/70">“{owner.quote}”</blockquote>
          <p className="mt-2 text-[12px] font-extrabold text-white/45">{owner.name}</p>
        </div>
      </SiteConfigSection>

      <SiteConfigSection title={copy.faqsLabel}>
        <div className="grid gap-2">
          {faq.items.map((item) => (
            <details key={item.id} className="group rounded-2xl bg-black/20 p-3.5 ring-1 ring-white/[0.06]">
              <summary className="cursor-pointer list-none text-[13px] font-extrabold text-white/75">{item.q}</summary>
              <p className="mt-2 text-[12px] font-semibold leading-relaxed text-white/45">{item.a}</p>
            </details>
          ))}
        </div>
      </SiteConfigSection>

      <SiteConfigSection title={copy.closerLabel}>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-amber-400/15 via-white/[0.03] to-blue/10 p-4 ring-1 ring-white/[0.08]">
          <div>
            <p className="text-xl font-black tracking-tight text-white">{closer.heading}</p>
            <p className="mt-1 text-[13px] font-semibold text-white/50">{closer.body}</p>
          </div>
          <SiteConfigPills items={[closer.ctaLabel]} />
        </div>
      </SiteConfigSection>
    </SiteConfigShell>
  )
}
