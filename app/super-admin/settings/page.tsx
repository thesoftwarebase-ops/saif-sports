import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSettings, getUi } from '@/data/site'
import { SettingsForm } from '@/components/super-admin/settings-form'
import { QuestionsManager } from '@/components/super-admin/questions-manager'

export const dynamic = 'force-dynamic'

// Staff settings section: live booking numbers handed to the client
// form, which owns validation + save in place (errors + toast).
export default async function SuperAdminSettingsPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    // Players bounce to their own dashboard, strangers to the staff door.
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const [ui, settings] = await Promise.all([getUi(), getSettings()])
  const staff = ui.staff
  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <SettingsForm
        initial={{
          bookingWindowDays: settings.bookingWindowDays,
          defaultSlotLengthMinutes: settings.defaultSlotLengthMinutes,
          defaultAdvancePercent: settings.defaultAdvancePercent,
          holdMinutes: settings.holdMinutes,
          unpaidExpiryMinutes: settings.unpaidExpiryMinutes ?? 30,
        }}
        copy={{
          heading: staff.settingsHeading,
          body: staff.settingsBody,
          windowLabel: staff.settingsWindowLabel,
          windowHint: staff.settingsWindowHint,
          holdLabel: staff.settingsHoldLabel,
          holdHint: staff.settingsHoldHint,
          unpaidLabel: staff.settingsUnpaidLabel,
          unpaidHint: staff.settingsUnpaidHint,
          saveLabel: staff.settingsSaveLabel,
          savingLabel: staff.settingsSavingLabel,
          savedTitle: staff.settingsSavedTitle,
          savedBody: staff.settingsSavedBody,
          invalidLabel: staff.settingsInvalidLabel,
          errWindowLabel: staff.settingsErrWindowLabel,
          errHoldLabel: staff.settingsErrHoldLabel,
          errUnpaidLabel: staff.settingsErrUnpaidLabel,
          failedLabel: staff.settingsFailedLabel,
        }}
      />
      <QuestionsManager
        copy={{
          heading: staff.questionsHeading,
          body: staff.questionsBody,
          placeholder: staff.questionsPlaceholder,
          addLabel: staff.questionsAddLabel,
          editLabel: staff.sportsEditLabel,
          removeLabel: staff.sportsRemoveLabel,
          confirmTitle: staff.sportsConfirmTitle,
          confirmBody: staff.questionsConfirmBody,
          confirmLabel: staff.sportsConfirmLabel,
          cancelLabel: staff.sportsCancelLabel,
          saveLabel: staff.questionsSaveLabel,
          savingLabel: staff.sportsSavingLabel,
          savedTitle: staff.questionsSavedTitle,
          removedTitle: staff.questionsRemovedTitle,
          errLabel: staff.questionsErrLabel,
          staleLabel: staff.courtsStaleLabel,
          failedLabel: staff.courtsSaveFailedLabel,
        }}
      />
    </section>
  )
}
