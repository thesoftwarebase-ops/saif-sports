// Mock staff login page content. Admins sign in with phone + password;
// Super-Admins sign in with email + password. Login-only, never self-created.

export const superAdminLoginPage = {
  backHomeLabel: 'Back to home',
  eyebrow: 'Super-Admin',
  heading: 'Super-admin login.',
  subheading: 'Sign in with your Super-Admin email and password.',
  form: {
    emailLabel: 'Email address',
    emailPlaceholder: 'Your Super-Admin email',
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
    noAccountLabel: 'No Super-Admin on that email.',
    wrongPasswordLabel: 'Wrong password. Try again.',
    lockedLabel: 'Too many wrong tries — locked for 15 minutes.',
    successHeading: 'Welcome back, chief.',
    successBody: 'Taking you to the console…',
  },
}

export const adminLoginPage = {
  backHomeLabel: 'Back to home',
  eyebrow: 'Admin access',
  heading: 'Admin login.',
  subheading: 'Sign in with your phone number and password.',
  form: {
    emailLabel: 'Phone number',
    emailPlaceholder: '10-digit mobile number',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Your password',
    submitLabel: 'Log in',
    sendingLabel: 'Logging in…',
    showPasswordLabel: 'Show password',
    hidePasswordLabel: 'Hide password',
    invalidEmailLabel: 'Enter a valid 10-digit phone number',
    requiredLabel: 'Required',
  },
  outcome: {
    failureHeading: 'Could not log in.',
    failureBody: 'Something went wrong on our side. Try again in a bit.',
    slowDownLabel: 'Too many tries — wait a bit and retry.',
    noAccountLabel: 'No Admin account on that phone number.',
    wrongPasswordLabel: 'Wrong password. Try again.',
    lockedLabel: 'Too many wrong tries — locked for 15 minutes.',
    successHeading: 'Welcome back.',
    successBody: 'Opening your admin console…',
  },
}
