// Mock Enquiry page content. All enquiry copy lives here; JSX never holds literals.
// Submissions are saved through POST /api/enquiries (mock array now, DB later)
// so every enquiry surfaces in the Super-Admin dashboard per the brief.

export const enquiryPage = {
  eyebrow: 'Talk to us',
  heading: 'Ask us anything.',
  subheading:
    'Questions about slots, gear, or the ground — send them here and we reply.',
  form: {
    nameLabel: 'Name',
    namePlaceholder: 'Your name',
    emailLabel: 'Email ID',
    emailPlaceholder: 'you@example.com',
    phoneLabel: 'Phone number',
    phonePlaceholder: 'Your 10-digit mobile number',
    questionLabel: 'Your question',
    questionPlaceholder: 'What do you want to know?',
    submitLabel: 'Send enquiry',
    sendingLabel: 'Sending…',
    sendAnotherLabel: 'Send another',
    requiredLabel: 'Required',
    invalidEmailLabel: 'Enter a valid email ID',
    invalidPhoneLabel: 'Enter a valid 10-digit number',
    successHeading: 'Enquiry sent.',
    successBody: 'We will get back to you on your phone or email soon.',
    failureHeading: 'Could not send.',
    failureBody: 'Something went wrong on our side. Try again in a bit.',
    slowDownLabel: 'Too many tries — wait a bit and resend.',
  },
}
