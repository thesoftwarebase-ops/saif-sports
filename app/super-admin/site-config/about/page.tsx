import { Info, MessageCircle, Play } from 'lucide-react'
import { getAboutHero, getUi } from '@/data/site'
import { AboutConfigEditor } from '@/components/super-admin/about-config-editor'
import { SiteConfigShell } from '@/components/super-admin/site-config-shell'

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
      <AboutConfigEditor
        initial={{ hero, video, owner, faq, closer, labels: ui.about }}
        copy={copy}
      />
    </SiteConfigShell>
  )
}
