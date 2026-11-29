// Mock staff login page content. Admins sign in with phone + password;
// Super-Admins sign in with email + password. Login-only, never self-created.

export const superAdminLoginPage = {
  eyebrow: 'Staff only',
  heading: 'Staff login.',
  subheading: 'Admins use phone + password. Super-Admins use email + password.',
  form: {
    emailLabel: 'Phone or email',
    emailPlaceholder: 'Admin phone or Super-Admin email',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Your password',
    submitLabel: 'Log in',
    sendingLabel: 'Logging in…',
    showPasswordLabel: 'Show password',
    hidePasswordLabel: 'Hide password',
    invalidEmailLabel: 'Enter a valid phone number or email address',
    requiredLabel: 'Required',
  },
  outcome: {
    failureHeading: 'Could not log in.',
    failureBody: 'Something went wrong on our side. Try again in a bit.',
    slowDownLabel: 'Too many tries — wait a bit and retry.',
    noAccountLabel: 'No staff account on that phone or email.',
    wrongPasswordLabel: 'Wrong password. Try again.',
    lockedLabel: 'Too many wrong tries — locked for 15 minutes.',
    successHeading: 'Welcome back, chief.',
    successBody: 'Taking you to the console…',
  },
}
