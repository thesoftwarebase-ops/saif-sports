import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAvatars, getSecurityQuestions, getUi } from '@/data/site'
import { AvatarPicker } from '@/components/profile/avatar-picker'
import { ProfileDetails } from '@/components/profile/profile-details'
import { ProfilePhone } from '@/components/profile/profile-phone'
import { ProfileSecurity } from '@/components/profile/profile-security'
import { ProfileLogout } from '@/components/profile/profile-logout'

export const dynamic = 'force-dynamic'

export default async function ProfilePage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session = (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  // Players only — staff use a separate profile/tab.
  if (session.role !== 'player') redirect('/super-admin')

  const [ui, avatars, questions] = await Promise.all([getUi(), getAvatars(), getSecurityQuestions()])

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <p className="text-xs font-bold uppercase tracking-wide text-red-300">{ui.stubs.profile.heading}</p>
      <h1 className="mt-1 max-w-xl truncate text-2xl font-extrabold">{session.user.username ?? session.user.email}</h1>
      <div className="mt-6 grid max-w-2xl gap-6">
        <ProfileDetails
          initialUsername={session.user.username ?? ''}
          initialEmail={typeof session.user.email === 'string' ? session.user.email : ''}
          initialTagline={typeof session.user.tagline === 'string' ? session.user.tagline : ''}
          copy={{
            heading: ui.profile.detailsHeading,
            body: ui.profile.detailsBody,
            usernameLabel: ui.profile.usernameLabel,
            usernamePlaceholder: ui.profile.usernamePlaceholder,
            emailLabel: ui.profile.emailLabel,
            emailPlaceholder: ui.profile.emailPlaceholder,
            emailHint: ui.profile.emailHint,
            emailInvalidLabel: ui.profile.emailInvalidLabel,
            emailTakenLabel: ui.profile.emailTakenLabel,
            taglineLabel: ui.profile.taglineLabel,
            taglinePlaceholder: ui.profile.taglinePlaceholder,
            saveLabel: ui.profile.detailsSaveLabel,
            savingLabel: ui.profile.detailsSavingLabel,
            savedTitle: ui.profile.detailsSavedTitle,
            savedBody: ui.profile.detailsSavedBody,
            requiredLabel: ui.profile.detailsRequiredLabel,
            invalidLabel: ui.profile.detailsInvalidLabel,
          }}
        />
        <AvatarPicker
          avatars={avatars}
          initialId={session.user.avatarId ?? null}
          initialBg={session.user.avatarBg ?? null}
          bgOptions={ui.profile.avatarBgOptions}
          copy={{
            heading: ui.profile.avatarHeading,
            saveLabel: ui.profile.avatarSaveLabel,
            savingLabel: ui.profile.avatarSavingLabel,
            savedTitle: ui.profile.avatarSavedTitle,
            savedBody: ui.profile.avatarSavedBody,
            bgHeading: ui.profile.avatarBgHeading,
          }}
        />
        <ProfilePhone
          currentPhone={session.user.phone ?? ''}
          copy={{
            heading: ui.profile.phoneHeading,
            body: ui.profile.phoneBody,
            currentPhoneLabel: ui.profile.currentPhoneLabel,
            newPhoneLabel: ui.profile.newPhoneLabel,
            newPhonePlaceholder: ui.profile.newPhonePlaceholder,
            sendCodeLabel: ui.profile.sendCodeLabel,
            sendingCodeLabel: ui.profile.sendingCodeLabel,
            codeLabel: ui.profile.codeLabel,
            codePlaceholder: ui.profile.codePlaceholder,
            sentToLabel: ui.profile.sentToLabel,
            verifyLabel: ui.profile.verifyPhoneLabel,
            verifyingLabel: ui.profile.verifyingPhoneLabel,
            resendLabel: ui.profile.resendCodeLabel,
            resentLabel: ui.profile.resentCodeLabel,
            backLabel: ui.profile.backLabel,
            slowDownLabel: ui.profile.slowDownLabel,
            requiredLabel: ui.profile.detailsRequiredLabel,
            invalidPhoneLabel: ui.profile.invalidPhoneLabel,
            invalidCodeLabel: ui.profile.invalidCodeLabel,
            expiredCodeLabel: ui.profile.expiredCodeLabel,
            takenLabel: ui.profile.takenPhoneLabel,
            savedTitle: ui.profile.phoneSavedTitle,
            savedBody: ui.profile.phoneSavedBody,
          }}
        />
        <ProfileSecurity
          questions={questions}
          copy={{
            heading: ui.profile.securityHeading,
            body: ui.profile.securityBody,
            currentPasswordLabel: ui.profile.currentPasswordLabel,
            currentPasswordPlaceholder: ui.profile.currentPasswordPlaceholder,
            newPasswordLabel: ui.profile.newPasswordLabel,
            newPasswordPlaceholder: ui.profile.newPasswordPlaceholder,
            showPasswordLabel: ui.profile.showPasswordLabel,
            hidePasswordLabel: ui.profile.hidePasswordLabel,
            passwordSaveLabel: ui.profile.passwordSaveLabel,
            passwordSavingLabel: ui.profile.passwordSavingLabel,
            passwordSavedTitle: ui.profile.passwordSavedTitle,
            passwordSavedBody: ui.profile.passwordSavedBody,
            requiredLabel: ui.profile.detailsRequiredLabel,
            invalidCurrentLabel: ui.profile.invalidCurrentLabel,
            invalidNewLabel: ui.profile.invalidNewLabel,
            securityQuestionLabel: ui.profile.securityQuestionLabel,
            securityAnswerLabel: ui.profile.securityAnswerLabel,
            securityAnswerPlaceholder: ui.profile.securityAnswerPlaceholder,
            securitySaveLabel: ui.profile.securitySaveLabel,
            securitySavingLabel: ui.profile.securitySavingLabel,
            securitySavedTitle: ui.profile.securitySavedTitle,
            securitySavedBody: ui.profile.securitySavedBody,
          }}
        />
        <ProfileLogout
          copy={{
            heading: ui.profile.logoutHeading,
            body: ui.profile.logoutBody,
            logoutLabel: ui.dashboard.logoutLabel,
            loggingOutLabel: ui.profile.loggingOutLabel,
            toastTitle: ui.dashboard.logoutToastTitle,
            toastBody: ui.dashboard.logoutToastBody,
          }}
        />
      </div>
    </section>
  )
}
