// Mock staff login page content. Admins sign in with phone + password;
// Super-Admins sign in with email + password. Login-only, never self-created.

export const superAdminLoginPage = {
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
  aside: {
    badge: 'Staff access only',
    heading: 'Run the day. Leave the paperwork.',
    body: 'Bookings, players and counter sales — one shift at a time.',
    items: [
      {
        title: 'Bookings & pending',
        body: 'See every slot, payment and balance that needs a follow-up.',
      },
      {
        title: 'Players',
        body: 'Find a player by name or phone without leaving the console.',
      },
      {
        title: 'Counter sales',
        body: 'Book walk-ins and record cash or GPay on the spot.',
      },
    ],
    helpLabel: 'Forgot your password?',
    helpBody: 'Ask a Super-Admin to reset it from the team screen.',
    securityLabel: 'Authorized Admins only. Sessions are protected and expire automatically.',
  },
  links: {
    superAdminPrompt: 'Super-Admin?',
    superAdminLabel: 'Use the Super-Admin door',
    playerPrompt: 'Player?',
    playerLabel: 'Go to player login',
    homeLabel: 'Back to Saif Sports',
  },
}
