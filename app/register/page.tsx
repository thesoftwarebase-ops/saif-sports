import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getRegisterPage, getSecurityQuestions } from '@/data/site'
import { RegisterForm } from '@/components/register/register-form'
import { LoginHomeButton } from '@/components/login/login-home-button'
import { ThemeToggle } from '@/components/theme/theme-toggle'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'
import { Reveal } from '@/components/ui/reveal'

// Public Register page: stepped player signup (details → OTP → done).
// Signed-in players never see it — they go straight to their dashboard.
// Form pages end in the form — no closing CTA, per the brief.
export const revalidate = 3600

export default async function RegisterPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  // Signed-in players go to their dashboard, staff to the console.
  if (session?.role === 'admin' || session?.role === 'super-admin') redirect('/super-admin')
  if (session) redirect('/dashboard')

  const [page, questions] = await Promise.all([getRegisterPage(), getSecurityQuestions()])

  return (
    <div data-public-page className="relative overflow-hidden">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_35%_at_50%_0%,rgba(31,58,147,0.4),transparent_70%),radial-gradient(30%_25%_at_90%_40%,rgba(37,99,235,0.12),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-2xl px-4 py-12 md:py-20">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Reveal>
            <LoginHomeButton label={page.backHomeLabel} />
          </Reveal>
          <Reveal delayMs={60}>
            <ThemeToggle />
          </Reveal>
        </div>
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
        <div className="mt-10">
          <RegisterForm
            steps={page.steps}
            form={page.form}
            otpCopy={page.otp}
            outcome={page.outcome}
            switchCopy={page.switchBlock}
            questions={questions}
          />
        </div>
      </div>
    </div>
  )
}
