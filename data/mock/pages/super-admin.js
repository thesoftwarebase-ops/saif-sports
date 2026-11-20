// Mock Super-Admin login page content. Staff entry only — login-only, no
// registration path can ever create an admin. Email + password (admins are
// seeded with email in Atlas, never a phone number).

export const superAdminLoginPage = {
  eyebrow: 'Staff only',
  heading: 'Super-admin login.',
  subheading: 'The keys to the catalog, settings, and dashboards.',
  form: {
    emailLabel: 'Email address',
    emailPlaceholder: 'Your admin email',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Your password',
    submitLabel: 'Log in',
    sendingLabel: 'Logging in…',
    showPasswordLabel: 'Show password',
    hidePasswordLabel: 'Hide password',
    invalidEmailLabel: 'Enter a valid email address',
    requiredLabel: 'Required',
  },
  outcome: {
    failureHeading: 'Could not log in.',
    failureBody: 'Something went wrong on our side. Try again in a bit.',
    slowDownLabel: 'Too many tries — wait a bit and retry.',
    noAccountLabel: 'No admin on that email.',
    wrongPasswordLabel: 'Wrong password. Try again.',
    lockedLabel: 'Too many wrong tries — locked for 15 minutes.',
    successHeading: 'Welcome back, chief.',
    successBody: 'Taking you to the console…',
  },
}
