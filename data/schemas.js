import { z } from 'zod'

// Shared primitives.

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
export const timeHHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM')
export const phoneSchema = z.string().min(10).max(16).trim()
export const paiseSchema = z.number().int().nonnegative()

// Site content (public pages).

export const contentSectionSchema = z.object({
  id: z.string(),
  heading: z.string().max(200),
  body: z.string().max(5000),
  image: z.string().nullable(),
  order: z.number().int(),
})

export const pageContentSchema = z.object({
  slug: z.string(),
  hero: z.object({
    heading: z.string().max(200),
    subheading: z.string().max(300),
    ctaLabel: z.string().max(50).nullable(),
  }),
  sections: z.array(contentSectionSchema),
  closer: z
    .object({
      heading: z.string().max(200),
      body: z.string().max(500),
      ctaLabel: z.string().max(100),
    })
    .nullable()
    .optional(),
})

// Sports + courts.

export const sportSchema = z.object({
  slug: z.string().min(1).max(100),
  name: z.string().min(1).max(100),
  description: z.string().max(1000),
  image: z.string().nullable(),
  order: z.number().int(),
  operatingHours: z.object({ open: timeHHMM, close: timeHHMM }),
  slotLengthMinutes: z.number().int().min(15).max(240),
  // Per-sport advance %; null inherits the settings default. The court
  // level wins over this whenever it is set.
  advancePercent: z.number().min(0).max(100).nullable(),
  // Sport-level price: what the card shows before any court-specific
  // pricing. Courts keep their own base price (source of truth for
  // booking math); this is the headline number.
  basePricePaise: paiseSchema,
  // Peak standard: a daily window priced at the peak rate. Null window
  // = no peak pricing. Courts may override the peak price.
  peakStart: timeHHMM.nullable(),
  peakEnd: timeHHMM.nullable(),
  peakPricePaise: paiseSchema.nullable(),
})

export const courtSchema = z.object({
  id: z.string(),
  sportId: z.string(),
  name: z.string().min(1).max(100),
  order: z.number().int(),
  // Null inherits the sport's base price (the booking fallback chain).
  basePricePaise: paiseSchema.nullable(),
  // Null inherits the sport's advance (then the global default).
  advancePercent: z.number().min(0).max(100).nullable(),
  // Per-court slot length; null inherits the sport's setting.
  slotLengthMinutes: z.number().int().min(15).max(240).nullable(),
  // Peak price override; null inherits the sport's peak price.
  peakPricePaise: paiseSchema.nullable(),
})

export const slotPriceSchema = z.object({
  courtId: z.string(),
  date: isoDate,
  slotStart: timeHHMM,
  pricePaise: paiseSchema,
})

// Staff slot-price write (set one block's price; clear and apply-to-all
// share the same shape minus the price).
export const slotPriceWriteInputSchema = z.object({
  courtId: z.string().min(1).max(100),
  date: isoDate,
  slotStart: timeHHMM,
  pricePaise: paiseSchema,
})

// Settings.

export const settingsSchema = z.object({
  venueName: z.string().max(200),
  venueArea: z.string().max(200),
  logoUrl: z.string().max(1_000_000).optional(),
  bookingWindowDays: z.number().int().min(1).max(30),
  defaultSlotLengthMinutes: z.number().int().min(15).max(240),
  defaultAdvancePercent: z.number().min(0).max(100),
  holdMinutes: z.number().int().min(1).max(30),
  unpaidExpiryMinutes: z.number().int().min(5).max(180),
  otpExpiryMinutes: z.number().int().min(1).max(30),
  currency: z.literal('INR'),
})

// Staff settings write (booking numbers only — venue words live with
// page settings). Every field optional; at least one must be present.
export const settingsWriteInputSchema = z
  .object({
    bookingWindowDays: z.number().int().min(1).max(30).optional(),
    defaultSlotLengthMinutes: z.number().int().min(15).max(240).optional(),
    defaultAdvancePercent: z.number().min(0).max(100).optional(),
    holdMinutes: z.number().int().min(1).max(30).optional(),
    unpaidExpiryMinutes: z.number().int().min(5).max(180).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'empty-patch' })

// Super-Admin integrations: one section per save. Secrets are optional
// write-only values; blank keeps the saved one. `clearSecrets` explicitly
// removes a saved value so the environment fallback can take over.
export const integrationSaveSchema = z.discriminatedUnion('section', [
  z.object({
    section: z.literal('payments'),
    values: z
      .object({
        keyId: z.string().trim().max(300).optional(),
        keySecret: z.string().max(500).optional(),
        webhookSecret: z.string().max(500).optional(),
        webhookUrl: z.string().trim().max(500).optional(),
        clearSecrets: z.array(z.enum(['keySecret', 'webhookSecret'])).max(2).optional(),
      })
      .strict(),
  }),
  z.object({
    section: z.literal('notifications'),
    values: z
      .object({
        adminPhone: z.string().trim().max(40).optional(),
        token: z.string().max(1000).optional(),
        phoneId: z.string().trim().max(100).optional(),
        businessAccountId: z.string().trim().max(100).optional(),
        otpTemplate: z.string().trim().max(100).optional(),
        confirmationTemplate: z.string().trim().max(100).optional(),
        templateLanguage: z.string().trim().max(20).optional(),
        otpExpiryMinutes: z.coerce.number().int().min(1).max(30).optional(),
        clearSecrets: z.array(z.enum(['token'])).max(1).optional(),
      })
      .strict(),
  }),
  z.object({
    section: z.literal('media'),
    values: z
      .object({
        publicKey: z.string().trim().max(300).optional(),
        privateKey: z.string().max(500).optional(),
        urlEndpoint: z.string().trim().max(500).optional(),
        clearSecrets: z.array(z.enum(['privateKey'])).max(1).optional(),
      })
      .strict(),
  }),
  z.object({
    section: z.literal('email'),
    values: z
      .object({
        accessKey: z.string().max(500).optional(),
        toEmail: z.string().trim().max(300).optional(),
        clearSecrets: z.array(z.enum(['accessKey'])).max(1).optional(),
      })
      .strict(),
  }),
])

// Auth.

export const securityQuestionSchema = z.object({
  id: z.string(),
  question: z.string().max(300),
})

export const avatarSchema = z.object({
  id: z.string(),
  path: z.string(),
  alt: z.string(),
})

export const userSchema = z.object({
  id: z.string(),
  username: z.string().min(1).max(100),
  phone: phoneSchema,
  email: z.string().email().optional(),
  passwordHash: z.string(),
  tagline: z.string().max(200),
  avatarId: z.string().nullable(),
  avatarBg: z.string().nullable(),
  securityQuestionId: z.string(),
  securityAnswerHash: z.string(),
  role: z.literal('player'),
  createdAt: z.string(),
})

// Bookings + payments.

export const bookingStatusSchema = z.enum(['pending', 'paid', 'cancelled', 'refund-done'])

export const bookingSchema = z.object({
  id: z.string(),
  userPhone: phoneSchema,
  customerName: z.string().max(100),
  sportSlug: z.string(),
  date: isoDate,
  courtId: z.string(),
  slotStart: timeHHMM,
  slotEnd: timeHHMM,
  status: bookingStatusSchema,
  amountPaise: paiseSchema,
  advancePaise: paiseSchema,
  paidPaise: paiseSchema,
  paymentMode: z.enum(['advance', 'full']),
  // The order this slot belongs to. Player bookings born in capture and
  // counter sales both carry it, so one sale is one order everywhere.
  orderId: z.string().optional(),
  cancelReason: z.string().max(500).optional(),
  createdAt: z.string(),
})

export const paymentSchema = z.object({
  id: z.string(),
  bookingId: z.string(),
  orderId: z.string().optional(),
  chargeId: z.string().optional(),
  razorpayPaymentId: z.string(),
  amountPaise: paiseSchema,
  currency: z.literal('INR'),
  status: z.enum(['created', 'captured', 'failed']),
  method: z.string().max(50),
  createdAt: z.string(),
})

export const extraChargeSchema = z.object({
  id: z.string(),
  bookingId: z.string(),
  // An order-level charge (raised for a whole sale) carries its order.
  orderId: z.string().optional(),
  label: z.string().min(1).max(200),
  amountPaise: paiseSchema,
  recordedBy: z.string(),
  paymentMode: z.enum(['pending', 'online', 'cash']),
  status: z.enum(['pending', 'paid']),
  createdAt: z.string(),
})

export const refundSchema = z.object({
  id: z.string(),
  bookingId: z.string(),
  amountPaise: paiseSchema,
  method: z.enum(['cash', 'gpay']),
  note: z.string().max(200),
  recordedBy: z.string(),
  createdAt: z.string(),
})

// Enquiries + disabled days.

export const enquiryStatusSchema = z.enum(['new', 'read', 'archived'])

export const enquirySchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100),
  email: z.string().email(),
  phone: phoneSchema,
  question: z.string().min(1).max(2000),
  createdAt: z.string(),
  // Older documents predate the inbox; they read as unread, not broken.
  status: enquiryStatusSchema.default('new'),
})

// About page content.

export const aboutSlideSchema = z.object({
  id: z.string(),
  caption: z.string().max(100),
  accent: z.string().max(50),
  image: z.string().min(1),
})

export const aboutHeroSchema = z.object({
  eyebrow: z.string().max(200),
  pre: z.string().max(200),
  post: z.string().max(200),
  subheading: z.string().max(300),
  slideSeconds: z.number().int().min(3).max(60).default(7),
  slides: z.array(aboutSlideSchema).min(1).max(6),
})

export const aboutCloserSchema = z.object({
  heading: z.string().max(200),
  body: z.string().max(500),
  ctaLabel: z.string().max(100),
})

export const aboutVideoSchema = z.object({
  eyebrow: z.string().max(200),
  heading: z.string().max(300),
  accent: z.string().max(50),
  body: z.string().max(1000),
  points: z.array(z.string().max(200)).min(1).max(6),
  video: z.object({ src: z.string().min(1) }),
  videoLabel: z.string().max(100),
  playLabel: z.string().max(50),
  pauseLabel: z.string().max(50),
  muteLabel: z.string().max(50),
  unmuteLabel: z.string().max(50),
  seekLabel: z.string().max(50),
})

export const aboutFaqSchema = z.object({
  eyebrow: z.string().max(200),
  heading: z.string().max(300),
  accent: z.string().max(50),
  items: z
    .array(
      z.object({
        id: z.string(),
        q: z.string().max(300),
        a: z.string().max(2000),
      }),
    )
    .min(1)
    .max(10),
})

export const aboutOwnerSchema = z.object({
  eyebrow: z.string().max(200),
  quote: z.string().max(2000),
  name: z.string().max(100),
  image: z.string().min(1),
  imageAlt: z.string().max(200),
})

export const aboutConfigInputSchema = z
  .object({
    hero: aboutHeroSchema,
    video: aboutVideoSchema,
    owner: aboutOwnerSchema,
    faq: aboutFaqSchema,
    closer: aboutCloserSchema,
    labels: z.object({
      carouselLabel: z.string().max(100),
      slidesLabel: z.string().max(50),
      showLabel: z.string().max(50),
      prevLabel: z.string().max(50),
      nextLabel: z.string().max(50),
    }),
  })
  .superRefine((value, ctx) => {
    const seen = new Set()
    value.hero.slides.forEach((slide, index) => {
      if (seen.has(slide.id)) {
        ctx.addIssue({ code: 'custom', message: 'duplicate-id', path: ['hero', 'slides', index, 'id'] })
      }
      seen.add(slide.id)
    })
    const faqIds = new Set()
    value.faq.items.forEach((item, index) => {
      if (faqIds.has(item.id)) {
        ctx.addIssue({ code: 'custom', message: 'duplicate-id', path: ['faq', 'items', index, 'id'] })
      }
      faqIds.add(item.id)
    })
  })

// Enquiry page (submissions saved for the Super-Admin dashboard).

export const enquiryFormSchema = z.object({
  nameLabel: z.string().min(1).max(50),
  namePlaceholder: z.string().min(1).max(100),
  emailLabel: z.string().min(1).max(50),
  emailPlaceholder: z.string().min(1).max(100),
  phoneLabel: z.string().min(1).max(50),
  phonePlaceholder: z.string().min(1).max(100),
  questionLabel: z.string().min(1).max(50),
  questionPlaceholder: z.string().min(1).max(200),
  submitLabel: z.string().min(1).max(50),
  sendingLabel: z.string().min(1).max(50),
  sendAnotherLabel: z.string().min(1).max(50),
  requiredLabel: z.string().min(1).max(50),
  invalidEmailLabel: z.string().min(1).max(100),
  invalidPhoneLabel: z.string().min(1).max(100),
  successHeading: z.string().min(1).max(200),
  successBody: z.string().min(1).max(500),
  failureHeading: z.string().min(1).max(200),
  failureBody: z.string().min(1).max(500),
  slowDownLabel: z.string().min(1).max(200),
})

export const enquiryPageSchema = z.object({
  eyebrow: z.string().min(1).max(100),
  heading: z.string().min(1).max(200),
  subheading: z.string().min(1).max(500),
  form: enquiryFormSchema,
})

export const loginFormSchema = z.object({
  phoneLabel: z.string().max(100),
  phonePlaceholder: z.string().max(100),
  passwordLabel: z.string().max(100),
  passwordPlaceholder: z.string().max(100),
  submitLabel: z.string().max(100),
  sendingLabel: z.string().max(100),
  showPasswordLabel: z.string().max(100),
  hidePasswordLabel: z.string().max(100),
  invalidPhoneLabel: z.string().max(200),
  requiredLabel: z.string().max(100),
})

export const loginOutcomeSchema = z.object({
  failureHeading: z.string().max(200),
  failureBody: z.string().max(500),
  slowDownLabel: z.string().max(200),
  noAccountLabel: z.string().max(300),
  wrongPasswordLabel: z.string().max(300),
  lockedLabel: z.string().max(300),
  successHeading: z.string().max(200),
  successBody: z.string().max(500),
})

export const loginForgotSchema = z.object({
  linkLabel: z.string().max(100),
  heading: z.string().max(200),
  body: z.string().max(500),
  phoneLabel: z.string().max(100),
  phonePlaceholder: z.string().max(100),
  continueLabel: z.string().max(100),
  sendingLabel: z.string().max(100),
  questionLabel: z.string().max(100),
  answerLabel: z.string().max(100),
  answerPlaceholder: z.string().max(100),
  newPasswordLabel: z.string().max(100),
  newPasswordPlaceholder: z.string().max(100),
  resetLabel: z.string().max(100),
  resettingLabel: z.string().max(100),
  backLabel: z.string().max(100),
  invalidAnswerLabel: z.string().max(300),
  invalidPasswordLabel: z.string().max(200),
  noAccountLabel: z.string().max(300),
  successHeading: z.string().max(200),
  successBody: z.string().max(500),
})

export const loginPageSchema = z.object({
  eyebrow: z.string().max(100),
  heading: z.string().max(200),
  subheading: z.string().max(500),
  form: loginFormSchema,
  outcome: loginOutcomeSchema,
  switchBlock: z.object({
    registerPromptLabel: z.string().max(200),
    registerLinkLabel: z.string().max(100),
  }),
  forgot: loginForgotSchema,
})

// Super-admin login page (staff only — login-only, never registered).

export const superAdminLoginFormSchema = z.object({
  emailLabel: z.string().max(100),
  emailPlaceholder: z.string().max(100),
  passwordLabel: z.string().max(100),
  passwordPlaceholder: z.string().max(100),
  submitLabel: z.string().max(100),
  sendingLabel: z.string().max(100),
  showPasswordLabel: z.string().max(100),
  hidePasswordLabel: z.string().max(100),
  invalidEmailLabel: z.string().max(200),
  requiredLabel: z.string().max(100),
})

export const superAdminLoginOutcomeSchema = z.object({
  failureHeading: z.string().max(200),
  failureBody: z.string().max(500),
  slowDownLabel: z.string().max(200),
  noAccountLabel: z.string().max(300),
  wrongPasswordLabel: z.string().max(300),
  lockedLabel: z.string().max(300),
  successHeading: z.string().max(200),
  successBody: z.string().max(500),
})

export const superAdminLoginPageSchema = z.object({
  eyebrow: z.string().max(100),
  heading: z.string().max(200),
  subheading: z.string().max(500),
  form: superAdminLoginFormSchema,
  outcome: superAdminLoginOutcomeSchema,
})

// Admin door adds a working-context panel. Kept separate so the existing
// Super-Admin content document keeps parsing unchanged.
export const adminLoginAsideSchema = z.object({
  badge: z.string().max(100),
  heading: z.string().max(200),
  body: z.string().max(500),
  items: z
    .array(
      z.object({
        title: z.string().max(100),
        body: z.string().max(300),
      }),
    )
    .max(3),
  helpLabel: z.string().max(100),
  helpBody: z.string().max(300),
  securityLabel: z.string().max(300),
})

export const adminLoginLinksSchema = z.object({
  superAdminPrompt: z.string().max(100),
  superAdminLabel: z.string().max(100),
  playerPrompt: z.string().max(100),
  playerLabel: z.string().max(100),
  homeLabel: z.string().max(100),
})

export const adminLoginPageSchema = superAdminLoginPageSchema.extend({
  aside: adminLoginAsideSchema,
  links: adminLoginLinksSchema,
})

// Register page (stepped form: details → OTP → done).

export const registerFormSchema = z.object({
  usernameLabel: z.string().max(100),
  usernamePlaceholder: z.string().max(100),
  phoneLabel: z.string().max(100),
  phonePlaceholder: z.string().max(100),
  emailLabel: z.string().max(100),
  emailPlaceholder: z.string().max(100),
  emailHint: z.string().max(200),
  passwordLabel: z.string().max(100),
  passwordPlaceholder: z.string().max(100),
  passwordHint: z.string().max(300),
  showPasswordLabel: z.string().max(100),
  hidePasswordLabel: z.string().max(100),
  taglineLabel: z.string().max(100),
  taglinePlaceholder: z.string().max(100),
  securityQuestionLabel: z.string().max(100),
  securityAnswerLabel: z.string().max(100),
  securityAnswerPlaceholder: z.string().max(100),
  continueLabel: z.string().max(100),
  sendingLabel: z.string().max(100),
  backLabel: z.string().max(100),
  invalidUsernameLabel: z.string().max(200),
  invalidPhoneLabel: z.string().max(200),
  invalidEmailLabel: z.string().max(200),
  invalidPasswordLabel: z.string().max(200),
  requiredLabel: z.string().max(100),
})

export const registerOtpSchema = z.object({
  heading: z.string().max(200),
  body: z.string().max(500),
  codeLabel: z.string().max(100),
  codePlaceholder: z.string().max(100),
  verifyLabel: z.string().max(100),
  verifyingLabel: z.string().max(100),
  resendLabel: z.string().max(100),
  resentLabel: z.string().max(200),
  invalidLabel: z.string().max(300),
  expiredLabel: z.string().max(300),
})

export const registerOutcomeSchema = z.object({
  successHeading: z.string().max(200),
  successBody: z.string().max(500),
  failureHeading: z.string().max(200),
  failureBody: z.string().max(500),
  slowDownLabel: z.string().max(200),
  takenLabel: z.string().max(300),
  emailTakenLabel: z.string().max(300),
  redirectLabel: z.string().max(200),
})

export const registerPageSchema = z.object({
  eyebrow: z.string().max(100),
  heading: z.string().max(200),
  subheading: z.string().max(500),
  steps: z.object({
    detailsLabel: z.string().max(100),
    otpLabel: z.string().max(100),
    doneLabel: z.string().max(100),
  }),
  form: registerFormSchema,
  otp: registerOtpSchema,
  outcome: registerOutcomeSchema,
  switchBlock: z.object({
    loginPromptLabel: z.string().max(200),
    loginLinkLabel: z.string().max(100),
  }),
})

// Events page (sections render only when they hold items).

export const eventsVideoSchema = z.object({
  id: z.string().min(1).max(120),
  src: z.string().min(1),
  // A short caption is shown on the reel tile and under the player.
  caption: z.string().min(1).max(300),
  // Enforced again by the player: these are 10-second event reels, not films.
  duration: z.number().positive().max(10),
})

export const eventsPhotoSchema = z.object({
  image: z.string().min(1),
  caption: z.string().min(1).max(300),
})

export const eventsItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  // Display range only ('Dec 20' or 'Dec 20 – 21') — never a Date type.
  date: z.string().min(1).max(100),
  details: z.string().min(1).max(1000),
  // Exactly three reels per event, then six photo assets. Title image =
  // photos[0] by contract; a second cover source would drift from the gallery.
  videos: z.array(eventsVideoSchema).length(3),
  photos: z.array(eventsPhotoSchema).length(6),
})

export const eventsSectionSchema = z.object({
  id: z.string().min(1),
  heading: z.string().min(1).max(200),
  items: z.array(eventsItemSchema),
})

export const eventsPageSchema = z
  .object({
    eyebrow: z.string().min(1).max(100),
    heading: z.string().min(1).max(200),
    subheading: z.string().min(1).max(500),
    emptyLabel: z.string().min(1).max(200),
    hire: z.object({
      heading: z.string().min(1).max(200),
      body: z.string().min(1).max(1000),
      ctaLabel: z.string().min(1).max(100),
    }),
    gallery: z.object({
      closeLabel: z.string().min(1).max(50),
      prevLabel: z.string().min(1).max(50),
      nextLabel: z.string().min(1).max(50),
      viewLabel: z.string().min(1).max(50),
      videosLabel: z.string().min(1).max(50),
      photosLabel: z.string().min(1).max(50),
      playLabel: z.string().min(1).max(50),
      videoLimitLabel: z.string().min(1).max(50),
      prevVideoLabel: z.string().min(1).max(50),
      nextVideoLabel: z.string().min(1).max(50),
      prevEventLabel: z.string().min(1).max(50).default('Previous event'),
      nextEventLabel: z.string().min(1).max(50).default('Next event'),
      secondsLabel: z.string().min(1).max(10),
    }),
    sections: z.array(eventsSectionSchema).min(1),
    closer: z.object({
      heading: z.string().min(1).max(200),
      body: z.string().min(1).max(500),
      ctaLabel: z.string().min(1).max(100),
    }),
  })
  .superRefine((page, ctx) => {
    const sectionIds = new Set()
    const eventIds = new Set()
    page.sections.forEach((section, sectionIndex) => {
      if (sectionIds.has(section.id)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Section ids must be unique.',
          path: ['sections', sectionIndex, 'id'],
        })
      }
      sectionIds.add(section.id)
      section.items.forEach((event, eventIndex) => {
        if (eventIds.has(event.id)) {
          ctx.addIssue({
            code: 'custom',
            message: 'Event ids must be unique across the page.',
            path: ['sections', sectionIndex, 'items', eventIndex, 'id'],
          })
        }
        eventIds.add(event.id)
        const videoIds = new Set()
        event.videos.forEach((video, videoIndex) => {
          if (videoIds.has(video.id)) {
            ctx.addIssue({
              code: 'custom',
              message: 'Video ids must be unique within an event.',
              path: ['sections', sectionIndex, 'items', eventIndex, 'videos', videoIndex, 'id'],
            })
          }
          videoIds.add(video.id)
        })
      })
    })
  })

// Home hero + testimonials.

export const heroSlideSchema = z.object({
  id: z.string(),
  caption: z.string().max(100),
  accent: z.string().max(50),
  poster: z.string().nullable(),
  videoWebm: z.string().nullable(),
  videoMp4: z.string().nullable(),
})

export const homeHeroSchema = z.object({
  eyebrow: z.string().max(200),
  pre: z.string().max(200),
  post: z.string().max(200),
  subheading: z.string().max(300),
  ctaLabel: z.string().max(50),
  carouselLabel: z.string().max(100),
  highlightsLabel: z.string().max(50),
  showLabel: z.string().max(50),
  prevLabel: z.string().max(50),
  nextLabel: z.string().max(50),
  slideSeconds: z.number().int().min(3).max(60).default(10),
  slides: z.array(heroSlideSchema).min(1).max(4),
})

export const testimonialSchema = z.object({
  // Independent of `users`: testimonials are editorial content with their own
  // author names. Never join to player accounts.
  id: z.string(),
  quote: z.string().min(1).max(500),
  name: z.string().min(1).max(100),
  handle: z.string().max(100),
})

export const homeSectionsSchema = z.object({
  experience: z.object({
    id: z.string(),
    eyebrow: z.string().max(200),
    heading: z.string().max(300),
    accent: z.string().max(50),
    body: z.string().max(2000),
    image: z.string().nullable(),
    label: z.string().max(100),
    ctaLabel: z.string().max(100),
    points: z.array(z.string().max(200)),
  }),
  stepsMeta: z.object({
    eyebrow: z.string().max(200),
    heading: z.string().max(300),
    accent: z.string().max(50),
    ctaLabel: z.string().max(100),
  }),
  testimonialsMeta: z.object({
    heading: z.string().max(300),
    mention: z.string().max(100),
  }),
  firstVisit: z.object({
    eyebrow: z.string().max(200),
    heading: z.string().max(300),
    accent: z.string().max(50),
    body: z.string().max(1000),
    points: z.array(
      z.object({
        id: z.string(),
        heading: z.string().max(200),
        accent: z.string().max(50),
        body: z.string().max(1000),
        image: z.string().nullable(),
      }),
    ),
    ctaLabel: z.string().max(100),
  }),
  steps: z.array(
    z.object({
      id: z.string(),
      heading: z.string().max(200),
      body: z.string().max(1000),
    }),
  ),
  visit: z.object({
    id: z.string(),
    eyebrow: z.string().max(200),
    heading: z.string().max(300),
    body: z.string().max(2000),
    enquiryCtaLabel: z.string().max(100),
  }),
  closer: z.object({
    id: z.string(),
    heading: z.string().max(300),
    body: z.string().max(1000),
    ctaLabel: z.string().max(100),
  }),
})

export const homeConfigInputSchema = z
  .object({
    hero: homeHeroSchema,
    sections: homeSectionsSchema,
    testimonials: z.array(testimonialSchema).max(100),
  })
  .superRefine((value, ctx) => {
    const check = (items, path) => {
      const seen = new Set()
      items.forEach((item, index) => {
        if (!item?.id) return
        if (seen.has(item.id)) {
          ctx.addIssue({ code: 'custom', message: 'duplicate-id', path: [...path, index, 'id'] })
        }
        seen.add(item.id)
      })
    }
    check(value.hero.slides, ['hero', 'slides'])
    check(value.sections.steps, ['sections', 'steps'])
    check(value.sections.firstVisit.points, ['sections', 'firstVisit', 'points'])
    check(value.testimonials, ['testimonials'])
  })

export const disabledDaySchema = z.object({
  date: isoDate,
  note: z.string().max(300),
})

// Staff closures (scoped day/blocks shutdown): date + note always;
// sport narrows to one sport, court to one court, start/end to a time
// window. All empty = whole venue, whole day. dayCancel stamps rows
// created by whole-day cancel so revert removes only its own shutdown.
export const closureSchema = z
  .object({
    date: isoDate,
    note: z.string().max(300),
    sport: z.string().min(1).max(100).nullable(),
    court: z.string().min(1).max(100).nullable(),
    start: timeHHMM.nullable(),
    end: timeHHMM.nullable(),
    dayCancel: isoDate.nullish(),
    dayCancelSport: z.string().min(1).max(100).nullish(),
    dayCancelCourt: z.string().min(1).max(100).nullish(),
    dayCancelStart: timeHHMM.nullish(),
    dayCancelEnd: timeHHMM.nullish(),
  })
  .refine((v) => v.court === null || v.sport !== null, { message: 'court-needs-sport' })
  .refine((v) => (v.start === null) === (v.end === null), { message: 'window-needs-both-ends' })
  .refine((v) => v.start === null || v.start !== v.end, { message: 'window-must-differ' })

// Central UI strings (navigation, buttons, dashboard, app metadata).

export const uiSchema = z.object({
  navigation: z.object({
    links: z.array(z.object({ href: z.string(), label: z.string().max(50) })),
    loginLabel: z.string().max(50),
    dashboardLabel: z.string().max(50),
    menuOpenLabel: z.string().max(50),
    menuCloseLabel: z.string().max(50),
    skipLabel: z.string().max(50),
    publicPagesLabel: z.string().max(100),
    primaryLabel: z.string().max(50),
  }),
  tabs: z.array(
    z.object({
      href: z.string(),
      label: z.string().max(50),
      icon: z.enum(['book', 'pending', 'profile']),
    }),
  ),
  staffTabs: z.array(
    z.object({
      href: z.string(),
      label: z.string().max(50),
      icon: z.enum(['console', 'sports', 'bookings', 'money', 'players', 'enquiries', 'admins', 'superAdmins', 'settings', 'siteConfig', 'profile']),
      mainOnly: z.boolean().optional(),
      superOnly: z.boolean().optional(),
      adminOnly: z.boolean().optional(),
    }),
  ),
  staff: z.object({
    title: z.string().max(200),
    body: z.string().max(500),
    playersTitle: z.string().max(100),
    playersBody: z.string().max(300),
    adminHomeHeading: z.string().max(100),
    adminHomeBody: z.string().max(300),
    adminHomeOpenLabel: z.string().max(50),
    adminProfile: z.object({
      heading: z.string().max(100),
      body: z.string().max(300),
      backLabel: z.string().max(50),
      detailsHeading: z.string().max(100),
      nameLabel: z.string().max(50),
      phoneLabel: z.string().max(50),
      roleLabel: z.string().max(50),
      roleValue: z.string().max(50),
      joinedLabel: z.string().max(50),
      lastLoginLabel: z.string().max(50),
      neverSignedInLabel: z.string().max(100),
      accountIdLabel: z.string().max(50),
      accessHeading: z.string().max(100),
      accessBody: z.string().max(300),
      securityHeading: z.string().max(100),
      securityBody: z.string().max(300),
    }),
    menuOpenLabel: z.string().max(50),
    menuCloseLabel: z.string().max(50),
    drawerLabel: z.string().max(50),
    roleAdminLabel: z.string().max(50),
    roleSuperAdminLabel: z.string().max(50),
    roleMainSuperAdminLabel: z.string().max(50),
    sportsHeading: z.string().max(100),
    sportsBody: z.string().max(300),
    sportsEmptyLabel: z.string().max(200),
    sportsCourtsLabel: z.string().max(100),
    sportsHoursLabel: z.string().max(100),
    sportsSlotLabel: z.string().max(100),
    sportsAdvanceLabel: z.string().max(100),
    sportsDefaultLabel: z.string().max(100),
    sportsBasePriceLabel: z.string().max(100),
    sportsAddLabel: z.string().max(100),
    sportsEditLabel: z.string().max(100),
    sportsRemoveLabel: z.string().max(100),
    sportsConfirmTitle: z.string().max(200),
    sportsConfirmBody: z.string().max(500),
    sportsConfirmLabel: z.string().max(100),
    sportsCancelLabel: z.string().max(100),
    sportsNameLabel: z.string().max(100),
    sportsNamePlaceholder: z.string().max(100),
    sportsNameHint: z.string().max(200),
    sportsDescHint: z.string().max(200),
    sportsCoverHint: z.string().max(200),
    sportsDescLabel: z.string().max(100),
    sportsDescPlaceholder: z.string().max(200),
    sportsImageLabel: z.string().max(100),
    sportsImagePlaceholder: z.string().max(200),
    sportsUploadLabel: z.string().max(100),
    sportsUploadButtonLabel: z.string().max(100),
    sportsUploadingLabel: z.string().max(100),
    sportsUploadedLabel: z.string().max(200),
    sportsUploadInvalidLabel: z.string().max(300),
    sportsUploadTooLargeLabel: z.string().max(300),
    sportsUploadFailedLabel: z.string().max(300),
    sportsUploadSessionLabel: z.string().max(300),
    sportsSlotInputLabel: z.string().max(100),
    sportsAdvanceInputLabel: z.string().max(100),
    sportsNewLabel: z.string().max(100),
    sportsNewBody: z.string().max(300),
    sportsDetailBackLabel: z.string().max(100),
    sportsDetailMissingLabel: z.string().max(200),
    sportsDetailDangerLabel: z.string().max(100),
    sportsDetailLabel: z.string().max(100),
    sportsInfoTitle: z.string().max(100),
    sportsInfoHours: z.string().max(300),
    sportsInfoSlot: z.string().max(300),
    sportsInfoAdvance: z.string().max(300),
    sportsInfoPrice: z.string().max(300),
    sportsInfoPeak: z.string().max(300),
    sportsInfoCourts: z.string().max(300),
    sportsSaveBadgeLabel: z.string().max(50),
    sportsPriceLabel: z.string().max(100),
    sportsPriceHint: z.string().max(200),
    sportsPeakStartLabel: z.string().max(100),
    sportsPeakEndLabel: z.string().max(100),
    sportsPeakPriceLabel: z.string().max(100),
    sportsPeakHint: z.string().max(300),
    sportsPeakInsideHint: z.string().max(200),
    sportsPeakBadgeLabel: z.string().max(50),
    sportsAdvanceMoneyLabel: z.string().max(100),
    sportsAdvanceMoneyHint: z.string().max(200),
    sportsCurrentLabel: z.string().max(50),
    sportsSectionIdentity: z.string().max(50),
    sportsSectionPricing: z.string().max(50),
    sportsSectionTiming: z.string().max(50),
    sportsSectionRules: z.string().max(50),
    sportsHoursHint: z.string().max(200),
    sportsSlotHint: z.string().max(200),
    sportsAdvanceHint: z.string().max(200),
    courtsNewLabel: z.string().max(100),
    courtsNewBody: z.string().max(300),
    courtsNameLabel: z.string().max(100),
    courtsNamePlaceholder: z.string().max(100),
    courtsNameHint: z.string().max(200),
    courtsPriceHint: z.string().max(200),
    courtsAdvanceHint: z.string().max(200),
    courtsSlotHint: z.string().max(200),
    courtsPriceLabel: z.string().max(100),
    courtsAdvanceLabel: z.string().max(100),
    courtsSlotLabel: z.string().max(100),
    courtsPeakHint: z.string().max(200),
    courtsSavedTitle: z.string().max(100),
    courtsRemovedTitle: z.string().max(100),
    courtsOpenLabel: z.string().max(100),
    courtsErrNameLabel: z.string().max(200),
    courtsErrPriceLabel: z.string().max(200),
    courtsErrAdvanceLabel: z.string().max(200),
    courtsErrSlotLabel: z.string().max(200),
    courtsErrPeakLabel: z.string().max(200),
    courtsStaleLabel: z.string().max(200),
    courtsSaveFailedLabel: z.string().max(200),
    slotsTitleLabel: z.string().max(100),
    slotsBodyLabel: z.string().max(200),
    slotsDateLabel: z.string().max(100),
    slotsDateHint: z.string().max(200),
    slotsEmptyLabel: z.string().max(200),
    slotsClosedLabel: z.string().max(200),
    slotsFailedLabel: z.string().max(200),
    slotsPeakLabel: z.string().max(50),
    slotsSpecialLabel: z.string().max(50),
    slotsPriceLabel: z.string().max(100),
    slotsPriceHint: z.string().max(200),
    slotsSetLabel: z.string().max(100),
    slotsClearLabel: z.string().max(100),
    slotsApplyAllLabel: z.string().max(100),
    slotsApplyAllTitle: z.string().max(100),
    slotsClearDayLabel: z.string().max(100),
    slotsClearAllLabel: z.string().max(100),
    slotsConfirmDay: z.string().max(200),
    slotsConfirmAll: z.string().max(200),
    slotsApplyAllHint: z.string().max(200),
    slotsSavedTitle: z.string().max(100),
    slotsClearedTitle: z.string().max(100),
    slotsAppliedTitle: z.string().max(100),
    slotsErrPriceLabel: z.string().max(200),
    slotsDisabledLabel: z.string().max(200),
    slotsElapsedLabel: z.string().max(200),
    slotsLoadingLabel: z.string().max(100),
    closeBlockLabel: z.string().max(100),
    closeCourtLabel: z.string().max(100),
    closeSportLabel: z.string().max(100),
    closeNoteLabel: z.string().max(100),
    closeNotePlaceholder: z.string().max(100),
    closeNoteHint: z.string().max(200),
    closeErrNoteLabel: z.string().max(200),
    closeListLabel: z.string().max(100),
    closeFullCourtLabel: z.string().max(100),
    closeFullSportLabel: z.string().max(100),
    closeEmptyLabel: z.string().max(200),
    reopenLabel: z.string().max(100),
    closedLabel: z.string().max(100),
    closeSavedTitle: z.string().max(100),
    closeRemovedTitle: z.string().max(100),
    closeWithBookingsTitle: z.string().max(100),
    closeWithBookingsLine: z.string().max(300),
    closeWithBookingsYes: z.string().max(100),
    closeErrNoteLabel: z.string().max(200),
    closeSportHeading: z.string().max(100),
    closeSportBody: z.string().max(200),
    closeDayHeading: z.string().max(100),
    closeDayBody: z.string().max(200),
    closeDateLabel: z.string().max(100),
    closeAddLabel: z.string().max(100),
    closeDayConfirmBody: z.string().max(200),
    settingsHeading: z.string().max(100),
    settingsBody: z.string().max(200),
    settingsWindowLabel: z.string().max(100),
    settingsWindowHint: z.string().max(200),
    settingsHoldLabel: z.string().max(100),
    settingsHoldHint: z.string().max(200),
    settingsUnpaidLabel: z.string().max(100),
    settingsUnpaidHint: z.string().max(200),
    settingsSaveLabel: z.string().max(100),
    settingsSavingLabel: z.string().max(100),
    settingsSavedTitle: z.string().max(100),
    settingsSavedBody: z.string().max(200),
    settingsInvalidLabel: z.string().max(200),
    settingsErrWindowLabel: z.string().max(200),
    settingsErrHoldLabel: z.string().max(200),
    settingsErrUnpaidLabel: z.string().max(200),
    settingsFailedLabel: z.string().max(200),
    questionsHeading: z.string().max(100),
    questionsBody: z.string().max(200),
    questionsPlaceholder: z.string().max(100),
    questionsAddLabel: z.string().max(100),
    questionsSaveLabel: z.string().max(100),
    questionsSavedTitle: z.string().max(100),
    questionsRemovedTitle: z.string().max(100),
    questionsErrLabel: z.string().max(200),
    questionsConfirmBody: z.string().max(200),
    superAdmins: z.object({
      heading: z.string().max(100),
      body: z.string().max(300),
      mainNote: z.string().max(300),
      mainLabel: z.string().max(50),
      youLabel: z.string().max(50),
      totalLabel: z.string().max(50),
      mainCountLabel: z.string().max(50),
      teamCountLabel: z.string().max(50),
      mainCardTitle: z.string().max(100),
      mainCardBody: z.string().max(300),
      teamHeading: z.string().max(100),
      teamBody: z.string().max(300),
      addedLabel: z.string().max(50),
      nameLabel: z.string().max(100),
      namePlaceholder: z.string().max(100),
      emailLabel: z.string().max(100),
      emailPlaceholder: z.string().max(100),
      passwordLabel: z.string().max(100),
      passwordPlaceholder: z.string().max(100),
      passwordHint: z.string().max(300),
      createLabel: z.string().max(100),
      createBody: z.string().max(300),
      creatingLabel: z.string().max(100),
      createdTitle: z.string().max(100),
      createdBody: z.string().max(200),
      failedLabel: z.string().max(200),
      duplicateLabel: z.string().max(200),
      invalidLabel: z.string().max(300),
      emptyLabel: z.string().max(100),
      editLabel: z.string().max(50),
      saveEditLabel: z.string().max(50),
      savingEditLabel: z.string().max(50),
      cancelLabel: z.string().max(50),
      removeLabel: z.string().max(50),
      confirmRemoveTitle: z.string().max(100),
      confirmRemoveBody: z.string().max(300),
      confirmRemoveLabel: z.string().max(50),
      updatedTitle: z.string().max(100),
      updatedBody: z.string().max(200),
      removedTitle: z.string().max(100),
      removedBody: z.string().max(200),
      passwordKeepHint: z.string().max(200),
      mainLockedLabel: z.string().max(200),
      editHeading: z.string().max(100),
    }),
    admins: z.object({
      heading: z.string().max(100),
      body: z.string().max(300),
      directoryLabel: z.string().max(100),
      liveLabel: z.string().max(50),
      emptyLabel: z.string().max(100),
      searchPlaceholder: z.string().max(100),
      searchLabel: z.string().max(50),
      clearSearchLabel: z.string().max(50),
      noMatchLabel: z.string().max(200),
      sortLabel: z.string().max(50),
      sortNewestLabel: z.string().max(50),
      sortOldestLabel: z.string().max(50),
      sortNameLabel: z.string().max(50),
      sortNameDescLabel: z.string().max(50),
      totalLabel: z.string().max(100),
      newThisMonthLabel: z.string().max(100),
      lastAddedLabel: z.string().max(100),
      countLabel: z.string().max(50),
      showingLabel: z.string().max(50),
      ofLabel: z.string().max(50),
      pageLabel: z.string().max(50),
      prevLabel: z.string().max(50),
      nextLabel: z.string().max(50),
      viewLabel: z.string().max(50),
      detailsHeading: z.string().max(100),
      accountIdLabel: z.string().max(100),
      roleLabel: z.string().max(50),
      adminRoleLabel: z.string().max(50),
      updatedLabel: z.string().max(100),
      lastLoginLabel: z.string().max(100),
      neverSignedInLabel: z.string().max(100),
      closeLabel: z.string().max(50),
      editBody: z.string().max(300),
      passwordShowLabel: z.string().max(50),
      passwordHideLabel: z.string().max(50),
      nameLabel: z.string().max(100),
      namePlaceholder: z.string().max(100),
      phoneLabel: z.string().max(100),
      phonePlaceholder: z.string().max(100),
      passwordLabel: z.string().max(100),
      passwordPlaceholder: z.string().max(100),
      passwordHint: z.string().max(300),
      createLabel: z.string().max(100),
      createBody: z.string().max(300),
      creatingLabel: z.string().max(100),
      createdTitle: z.string().max(100),
      createdBody: z.string().max(200),
      failedLabel: z.string().max(200),
      duplicateLabel: z.string().max(200),
      invalidLabel: z.string().max(300),
      editLabel: z.string().max(50),
      saveEditLabel: z.string().max(50),
      savingEditLabel: z.string().max(50),
      cancelLabel: z.string().max(50),
      removeLabel: z.string().max(50),
      confirmRemoveTitle: z.string().max(100),
      confirmRemoveBody: z.string().max(300),
      confirmRemoveLabel: z.string().max(50),
      updatedTitle: z.string().max(100),
      updatedBody: z.string().max(200),
      removedTitle: z.string().max(100),
      removedBody: z.string().max(200),
      passwordKeepHint: z.string().max(200),
      editHeading: z.string().max(100),
      addedLabel: z.string().max(50),
    }),
    players: z.object({
      heading: z.string().max(100),
      body: z.string().max(300),
      directoryLabel: z.string().max(100),
      liveLabel: z.string().max(50),
      counterCustomerLabel: z.string().max(100),
      searchPlaceholder: z.string().max(100),
      searchLabel: z.string().max(50),
      emptyLabel: z.string().max(200),
      countLabel: z.string().max(50),
      joinedLabel: z.string().max(50),
      phoneLabel: z.string().max(50),
      emailLabel: z.string().max(50),
      noEmailLabel: z.string().max(100),
      clearLabel: z.string().max(50),
      totalLabel: z.string().max(100),
      newThisMonthLabel: z.string().max(100),
      matchingLabel: z.string().max(50),
      sortLabel: z.string().max(50),
      sortNewestLabel: z.string().max(50),
      sortOldestLabel: z.string().max(50),
      sortNameLabel: z.string().max(50),
      sortNameDescLabel: z.string().max(50),
      sortPhoneLabel: z.string().max(50),
      showingLabel: z.string().max(50),
      ofLabel: z.string().max(50),
      prevLabel: z.string().max(50),
      nextLabel: z.string().max(50),
      pageLabel: z.string().max(50),
      noMatchLabel: z.string().max(200),
      clearSearchLabel: z.string().max(50),
      playerRoleLabel: z.string().max(50),
      allLabel: z.string().max(50),
      registeredLabel: z.string().max(50),
      manualLabel: z.string().max(50),
      manualBadgeLabel: z.string().max(50),
      unregisteredLabel: z.string().max(50),
      unregisteredBadgeLabel: z.string().max(50),
      manualBookingsLabel: z.string().max(50),
      lastBookingLabel: z.string().max(50),
      addPlayerLabel: z.string().max(50),
      openPlayerLabel: z.string().max(50),
    }),
    playerDetail: z.object({
      backLabel: z.string().max(100),
      missingLabel: z.string().max(200),
      accountHeading: z.string().max(100),
      bookingsHeading: z.string().max(100),
      paymentsHeading: z.string().max(100),
      chargesHeading: z.string().max(100),
      editLabel: z.string().max(50),
      saveLabel: z.string().max(100),
      savingLabel: z.string().max(50),
      cancelLabel: z.string().max(50),
      deleteLabel: z.string().max(100),
      confirmDeleteTitle: z.string().max(100),
      confirmDeleteBody: z.string().max(300),
      confirmDeleteLabel: z.string().max(100),
      createAccountLabel: z.string().max(100),
      manualHeading: z.string().max(100),
      manualBody: z.string().max(300),
      emptyBookings: z.string().max(100),
      emptyPayments: z.string().max(100),
      emptyCharges: z.string().max(100),
      updatedTitle: z.string().max(100),
      deletedTitle: z.string().max(100),
      failedLabel: z.string().max(200),
      duplicateLabel: z.string().max(200),
      invalidLabel: z.string().max(200),
      registeredBadge: z.string().max(50),
      manualBadge: z.string().max(50),
      totalBookingsLabel: z.string().max(50),
      totalValueLabel: z.string().max(50),
      paidLabel: z.string().max(50),
      dueLabel: z.string().max(50),
      manualSlotsLabel: z.string().max(50),
      accountIdLabel: z.string().max(100),
      avatarHeading: z.string().max(100),
      avatarHint: z.string().max(300),
      avatarClearLabel: z.string().max(100),
      backdropHeading: z.string().max(100),
      bookingFilterLabel: z.string().max(100),
      paymentFilterLabel: z.string().max(100),
      searchBookingsPlaceholder: z.string().max(150),
      searchPaymentsPlaceholder: z.string().max(150),
      allStatusLabel: z.string().max(50),
      allSportsLabel: z.string().max(50),
      allSourcesLabel: z.string().max(50),
      dueStatusLabel: z.string().max(50),
      statusPendingLabel: z.string().max(50),
      statusPaidLabel: z.string().max(50),
      statusCancelledLabel: z.string().max(50),
      statusRefundedLabel: z.string().max(50),
      statusCapturedLabel: z.string().max(50),
      statusCreatedLabel: z.string().max(50),
      statusFailedLabel: z.string().max(50),
      onlineSourceLabel: z.string().max(50),
      manualSourceLabel: z.string().max(50),
      fromLabel: z.string().max(50),
      toLabel: z.string().max(50),
      clearFiltersLabel: z.string().max(100),
      searchLabel: z.string().max(50),
      matchesLabel: z.string().max(50),
      noBookingMatchLabel: z.string().max(200),
      noPaymentMatchLabel: z.string().max(200),
      showingLabel: z.string().max(50),
      ofLabel: z.string().max(50),
      pageLabel: z.string().max(50),
      prevLabel: z.string().max(50),
      nextLabel: z.string().max(50),
      bookingRefLabel: z.string().max(50),
      orderRefLabel: z.string().max(50),
      sourceLabel: z.string().max(50),
      methodLabel: z.string().max(50),
      bookingsCountLabel: z.string().max(50),
      paymentsCountLabel: z.string().max(50),
      nameLabel: z.string().max(100),
      namePlaceholder: z.string().max(100),
      phoneLabel: z.string().max(100),
      phonePlaceholder: z.string().max(100),
      emailLabel: z.string().max(100),
      emailPlaceholder: z.string().max(100),
      taglineLabel: z.string().max(100),
      taglinePlaceholder: z.string().max(100),
      passwordLabel: z.string().max(100),
      passwordHint: z.string().max(300),
      noEmailLabel: z.string().max(100),
      joinedLabel: z.string().max(50),
      lastBookingLabel: z.string().max(50),
    }),
    playerCreate: z.object({
      backLabel: z.string().max(100),
      heading: z.string().max(100),
      body: z.string().max(300),
      createLabel: z.string().max(100),
      creatingLabel: z.string().max(50),
      createdTitle: z.string().max(100),
      createdBody: z.string().max(200),
      invalidLabel: z.string().max(300),
      duplicateLabel: z.string().max(200),
      failedLabel: z.string().max(200),
    }),
    enquiries: z.object({
      title: z.string().max(100),
      body: z.string().max(300),
      totalLabel: z.string().max(100),
      newLabel: z.string().max(50),
      lastReceivedLabel: z.string().max(100),
      noneLabel: z.string().max(100),
      searchLabel: z.string().max(100),
      searchPlaceholder: z.string().max(200),
      clearSearchLabel: z.string().max(100),
      clearFiltersLabel: z.string().max(100),
      filterAllLabel: z.string().max(50),
      filterNewLabel: z.string().max(50),
      filterReadLabel: z.string().max(50),
      filterArchivedLabel: z.string().max(50),
      statusNewLabel: z.string().max(50),
      statusReadLabel: z.string().max(50),
      statusArchivedLabel: z.string().max(50),
      openLabel: z.string().max(50),
      closeLabel: z.string().max(50),
      markReadLabel: z.string().max(100),
      markUnreadLabel: z.string().max(100),
      archiveLabel: z.string().max(100),
      restoreLabel: z.string().max(100),
      emailLabel: z.string().max(50),
      phoneLabel: z.string().max(50),
      questionLabel: z.string().max(100),
      receivedLabel: z.string().max(50),
      contactEmailLabel: z.string().max(100),
      contactPhoneLabel: z.string().max(100),
      emptyLabel: z.string().max(300),
      emptyFilterLabel: z.string().max(200),
      emailMissingTitle: z.string().max(100),
      emailMissingBody: z.string().max(300),
      emailSettingsLabel: z.string().max(100),
      previousLabel: z.string().max(50),
      nextLabel: z.string().max(50),
      pageLabel: z.string().max(50),
      ofLabel: z.string().max(20),
      showingLabel: z.string().max(50),
      detailLabel: z.string().max(100),
      savedTitle: z.string().max(100),
      savedBody: z.string().max(200),
      saveFailedLabel: z.string().max(200),
      invalidLabel: z.string().max(200),
    }),
    siteConfig: z.object({
      heading: z.string().max(100),
      body: z.string().max(300),
      hubBody: z.string().max(300),
      cardsHeading: z.string().max(100),
      cardsBody: z.string().max(300),
      areasLabel: z.string().max(50),
      publicPageTypeLabel: z.string().max(50),
      chromeTypeLabel: z.string().max(50),
      openCardLabel: z.string().max(50),
      backLabel: z.string().max(100),
      livePageLabel: z.string().max(50),
      snapshotLabel: z.string().max(100),
      homeBody: z.string().max(300),
      aboutBody: z.string().max(300),
      enquiryBody: z.string().max(300),
      eventsBody: z.string().max(300),
      navbarBody: z.string().max(300),
      footerBody: z.string().max(300),
      slidesLabel: z.string().max(50),
      faqsLabel: z.string().max(50),
      fieldsLabel: z.string().max(50),
      collectionsLabel: z.string().max(50),
      photosLabel: z.string().max(50),
      videosLabel: z.string().max(50),
      linksLabel: z.string().max(50),
      socialsLabel: z.string().max(50),
      stepsLabel: z.string().max(50),
      testimonialsLabel: z.string().max(50),
      heroLabel: z.string().max(100),
      experienceLabel: z.string().max(100),
      bookingStepsLabel: z.string().max(100),
      firstVisitLabel: z.string().max(100),
      ownerLabel: z.string().max(100),
      videoLabel: z.string().max(100),
      formLabel: z.string().max(100),
      hireLabel: z.string().max(100),
      closerLabel: z.string().max(100),
      publicLinksLabel: z.string().max(100),
      labelsLabel: z.string().max(100),
      brandLabel: z.string().max(100),
      headingsLabel: z.string().max(100),
      addressLabel: z.string().max(100),
      rightsLabel: z.string().max(100),
      navbarSaveLabel: z.string().max(100),
      navbarSavingLabel: z.string().max(100),
      navbarSavedTitle: z.string().max(100),
      navbarSavedBody: z.string().max(200),
      navbarSaveFailedLabel: z.string().max(200),
      navbarInvalidLabel: z.string().max(200),
      navbarDuplicateHrefLabel: z.string().max(200),
      navbarUnsavedLabel: z.string().max(100),
      navbarCleanLabel: z.string().max(100),
      navbarResetLabel: z.string().max(100),
      brandNameLabel: z.string().max(100),
      brandNamePlaceholder: z.string().max(100),
      brandAreaLabel: z.string().max(100),
      brandAreaPlaceholder: z.string().max(100),
      logoLabel: z.string().max(100),
      logoHint: z.string().max(300),
      logoUploadLabel: z.string().max(100),
      logoUploadingLabel: z.string().max(100),
      logoReplaceLabel: z.string().max(100),
      logoRemoveLabel: z.string().max(100),
      logoUploadFailedLabel: z.string().max(200),
      logoInvalidLabel: z.string().max(200),
      logoTooLargeLabel: z.string().max(200),
      linksBody: z.string().max(300),
      addLinkLabel: z.string().max(100),
      linkLabelLabel: z.string().max(100),
      linkHrefLabel: z.string().max(100),
      linkMoveUpLabel: z.string().max(100),
      linkMoveDownLabel: z.string().max(100),
      linkRemoveLabel: z.string().max(100),
      linksAllUsedLabel: z.string().max(200),
      ctaHeading: z.string().max(100),
      ctaBody: z.string().max(300),
      loginLabel: z.string().max(100),
      dashboardLabel: z.string().max(100),
      menuHeading: z.string().max(100),
      menuBody: z.string().max(300),
      menuOpenLabel: z.string().max(100),
      menuCloseLabel: z.string().max(100),
      publicPagesLabel: z.string().max(100),
      skipLabel: z.string().max(100),
      primaryLabel: z.string().max(100),
      installHeading: z.string().max(100),
      installBody: z.string().max(300),
      installTitleLabel: z.string().max(100),
      installCaptionLabel: z.string().max(100),
      previewHeading: z.string().max(100),
      previewBody: z.string().max(300),
      previewDesktopLabel: z.string().max(100),
      previewMobileLabel: z.string().max(100),
      footerSaveLabel: z.string().max(100),
      footerSavingLabel: z.string().max(100),
      footerSavedTitle: z.string().max(100),
      footerSavedBody: z.string().max(200),
      footerSaveFailedLabel: z.string().max(200),
      footerInvalidLabel: z.string().max(200),
      footerDuplicateSocialLabel: z.string().max(200),
      footerUnsavedLabel: z.string().max(100),
      footerCleanLabel: z.string().max(100),
      footerResetLabel: z.string().max(100),
      footerPreviewLabel: z.string().max(100),
      footerBrandSharedLabel: z.string().max(300),
      footerLinksSharedLabel: z.string().max(300),
      footerHeadingsBody: z.string().max(300),
      footerSocialsBody: z.string().max(300),
      footerAddressBody: z.string().max(300),
      linksHeadingLabel: z.string().max(100),
      contactHeadingLabel: z.string().max(100),
      socialHeadingLabel: z.string().max(100),
      directionsLabelLabel: z.string().max(100),
      rightsLineLabel: z.string().max(100),
      socialNetworkLabel: z.string().max(100),
      socialUrlLabel: z.string().max(100),
      addSocialLabel: z.string().max(100),
      removeSocialLabel: z.string().max(100),
      socialsAllUsedLabel: z.string().max(200),
      instagramLabel: z.string().max(50),
      youtubeLabel: z.string().max(50),
      facebookLabel: z.string().max(50),
      publicHeading: z.string().max(100),
      publicBody: z.string().max(300),
      homeLabel: z.string().max(50),
      aboutLabel: z.string().max(50),
      enquiryLabel: z.string().max(50),
      eventsLabel: z.string().max(50),
      navbarLabel: z.string().max(50),
      footerLabel: z.string().max(50),
      openLabel: z.string().max(50),
      bookingHeading: z.string().max(100),
      bookingBody: z.string().max(300),
      windowLabel: z.string().max(100),
      holdLabel: z.string().max(100),
      unpaidLabel: z.string().max(100),
      daysLabel: z.string().max(50),
      minutesLabel: z.string().max(50),
      editSettingsLabel: z.string().max(100),
      integrationsHeading: z.string().max(100),
      integrationsBody: z.string().max(300),
      modeLabel: z.string().max(50),
      mockLabel: z.string().max(50),
      liveLabel: z.string().max(50),
      vaultLabel: z.string().max(50),
      readyLabel: z.string().max(50),
      missingLabel: z.string().max(50),
      editIntegrationsLabel: z.string().max(100),
      home: z.object({
        saveLabel: z.string().max(100),
        savingLabel: z.string().max(100),
        savedTitle: z.string().max(100),
        savedBody: z.string().max(200),
        saveFailedLabel: z.string().max(200),
        invalidLabel: z.string().max(200),
        unsavedLabel: z.string().max(100),
        cleanLabel: z.string().max(100),
        resetLabel: z.string().max(100),
        outlineLabel: z.string().max(100),
        heroBody: z.string().max(300),
        experienceBody: z.string().max(300),
        stepsBody: z.string().max(300),
        testimonialsBody: z.string().max(300),
        firstVisitBody: z.string().max(300),
        closerBody: z.string().max(300),
        eyebrowLabel: z.string().max(100),
        headingLabel: z.string().max(100),
        accentLabel: z.string().max(100),
        bodyLabel: z.string().max(100),
        labelLabel: z.string().max(100),
        ctaLabel: z.string().max(100),
        imageLabel: z.string().max(100),
        captionLabel: z.string().max(100),
        urlLabel: z.string().max(100),
        urlHint: z.string().max(300),
        quoteLabel: z.string().max(100),
        nameLabel: z.string().max(100),
        handleLabel: z.string().max(100),
        secondsLabel: z.string().max(100),
        secondsHint: z.string().max(300),
        addLabel: z.string().max(100),
        removeLabel: z.string().max(100),
        moveUpLabel: z.string().max(100),
        moveDownLabel: z.string().max(100),
        uploadLabel: z.string().max(100),
        uploadingLabel: z.string().max(100),
        uploadFailedLabel: z.string().max(200),
        uploadInvalidLabel: z.string().max(200),
        uploadTooLargeLabel: z.string().max(200),
        videoUploadLabel: z.string().max(100),
        videoHint: z.string().max(200),
        videoInvalidLabel: z.string().max(200),
        videoTooLargeLabel: z.string().max(200),
        videoLiveOnlyLabel: z.string().max(200),
        noItemsLabel: z.string().max(100),
        quoteLimitLabel: z.string().max(100),
        slidesHint: z.string().max(300),
        preLabel: z.string().max(100),
        postLabel: z.string().max(100),
        subheadingLabel: z.string().max(100),
        carouselLabelLabel: z.string().max(100),
        highlightsLabelLabel: z.string().max(100),
        showLabelLabel: z.string().max(100),
        previousLabel: z.string().max(100),
        nextLabel: z.string().max(100),
        posterLabel: z.string().max(100),
        webmLabel: z.string().max(100),
        mp4Label: z.string().max(100),
        pointsLabel: z.string().max(100),
        stepsListLabel: z.string().max(100),
        visitCardLabel: z.string().max(100),
        mentionLabel: z.string().max(100),
        addSlideLabel: z.string().max(100),
        addStepLabel: z.string().max(100),
        addPointLabel: z.string().max(100),
        addTestimonialLabel: z.string().max(100),
        slideLabel: z.string().max(100),
        stepLabel: z.string().max(100),
        pointLabel: z.string().max(100),
        testimonialLabel: z.string().max(100),
        slideLimitLabel: z.string().max(100),
      }),
      about: z.object({
        saveLabel: z.string().max(100),
        savingLabel: z.string().max(100),
        savedTitle: z.string().max(100),
        savedBody: z.string().max(200),
        saveFailedLabel: z.string().max(200),
        invalidLabel: z.string().max(200),
        unsavedLabel: z.string().max(100),
        cleanLabel: z.string().max(100),
        resetLabel: z.string().max(100),
        outlineLabel: z.string().max(100),
        heroBody: z.string().max(300),
        videoBody: z.string().max(300),
        ownerBody: z.string().max(300),
        faqBody: z.string().max(300),
        closerBody: z.string().max(300),
        imageAltLabel: z.string().max(100),
        videoSrcLabel: z.string().max(100),
        videoLabelLabel: z.string().max(100),
        carouselLabelLabel: z.string().max(100),
        slidesLabelLabel: z.string().max(100),
        showLabelLabel: z.string().max(100),
        previousLabel: z.string().max(100),
        nextLabel: z.string().max(100),
        playLabel: z.string().max(50),
        pauseLabel: z.string().max(50),
        muteLabel: z.string().max(50),
        unmuteLabel: z.string().max(50),
        seekLabel: z.string().max(50),
        faqLabel: z.string().max(100),
        questionLabel: z.string().max(100),
        answerLabel: z.string().max(100),
        addFaqLabel: z.string().max(100),
      }),
      enquiry: z.object({
        saveLabel: z.string().max(100),
        savingLabel: z.string().max(100),
        savedTitle: z.string().max(100),
        savedBody: z.string().max(200),
        saveFailedLabel: z.string().max(200),
        invalidLabel: z.string().max(200),
        unsavedLabel: z.string().max(100),
        cleanLabel: z.string().max(100),
        resetLabel: z.string().max(100),
        outlineLabel: z.string().max(100),
        introBody: z.string().max(300),
        formBody: z.string().max(300),
        validationBody: z.string().max(300),
        outcomeBody: z.string().max(300),
        placeholderLabel: z.string().max(100),
        formFieldsHeading: z.string().max(100),
        submitHeading: z.string().max(100),
        validationHeading: z.string().max(100),
        outcomeHeading: z.string().max(100),
        sharedRailNote: z.string().max(300),
        submitLabelField: z.string().max(100),
        sendingLabelField: z.string().max(100),
        sendAnotherField: z.string().max(100),
        requiredMessageLabel: z.string().max(100),
        invalidEmailMessageLabel: z.string().max(100),
        invalidPhoneMessageLabel: z.string().max(100),
        successHeadingLabel: z.string().max(100),
        successBodyLabel: z.string().max(100),
        failureHeadingLabel: z.string().max(100),
        failureBodyLabel: z.string().max(100),
        slowDownMessageLabel: z.string().max(100),
      }),
      events: z.object({
        saveLabel: z.string().max(100),
        savingLabel: z.string().max(100),
        savedTitle: z.string().max(100),
        savedBody: z.string().max(200),
        saveFailedLabel: z.string().max(200),
        invalidLabel: z.string().max(200),
        unsavedLabel: z.string().max(100),
        cleanLabel: z.string().max(100),
        resetLabel: z.string().max(100),
        outlineLabel: z.string().max(100),
        heroBody: z.string().max(300),
        hireBody: z.string().max(300),
        collectionsBody: z.string().max(300),
        galleryBody: z.string().max(300),
        closerBody: z.string().max(300),
        eventBody: z.string().max(300),
        videosBody: z.string().max(300),
        photosBody: z.string().max(300),
        addSectionLabel: z.string().max(100),
        addEventLabel: z.string().max(100),
        sectionLabel: z.string().max(100),
        eventLabel: z.string().max(100),
        eventNameLabel: z.string().max(100),
        dateLabel: z.string().max(100),
        detailsLabel: z.string().max(100),
        emptyLabelLabel: z.string().max(100),
        galleryLabelsHeading: z.string().max(100),
        videosTabLabel: z.string().max(100),
        photosTabLabel: z.string().max(100),
        playLabel: z.string().max(100),
        videoLimitLabel: z.string().max(100),
        viewLabelLabel: z.string().max(100),
        closeLabelLabel: z.string().max(100),
        previousPhotoLabel: z.string().max(100),
        nextPhotoLabel: z.string().max(100),
        previousVideoLabel: z.string().max(100),
        nextVideoLabel: z.string().max(100),
        previousEventLabel: z.string().max(100),
        nextEventLabel: z.string().max(100),
        secondsLabel: z.string().max(100),
        videoSourceLabel: z.string().max(100),
        videoLengthLabel: z.string().max(100),
        videoRetryLabel: z.string().max(100),
        videoPendingLabel: z.string().max(100),
        videoUnavailableLabel: z.string().max(100),
        videoFailedLabel: z.string().max(300),
        videoTooLongLabel: z.string().max(200),
        videoMissingLabel: z.string().max(200),
        videoHint: z.string().max(300),
        addPhotoLabel: z.string().max(100),
        photoMinimumLabel: z.string().max(200),
        photoMaximumLabel: z.string().max(200),
        videoCountLabel: z.string().max(100),
        photoCountLabel: z.string().max(100),
        assetsMaxLabel: z.string().max(100),
        compressLabel: z.string().max(100),
        compressOnLabel: z.string().max(50),
        compressOffLabel: z.string().max(50),
        compressHint: z.string().max(300),
        uploadImagesLabel: z.string().max(100),
        uploadImagesHint: z.string().max(300),
        emptyPhotoLabel: z.string().max(100),
        coverPhotoLabel: z.string().max(100),
        clearPhotoLabel: z.string().max(100),
        replacePhotoLabel: z.string().max(100),
        imagesUploadedTitle: z.string().max(100),
        imagesUploadedBody: z.string().max(200),
        defaultPhotoCaption: z.string().max(100),
        noSectionsLabel: z.string().max(200),
        noEventsLabel: z.string().max(200),
        addSectionFirstLabel: z.string().max(200),
      }),
    }),
    sportsOpenLabel: z.string().max(100),
    sportsCloseLabel: z.string().max(100),
    sportsSaveLabel: z.string().max(100),
    sportsSavingLabel: z.string().max(100),
    sportsSavedTitle: z.string().max(100),
    sportsSavedBody: z.string().max(200),
    sportsRemovedTitle: z.string().max(100),
    sportsRemovedBody: z.string().max(200),
    sportsRequiredLabel: z.string().max(100),
    sportsInvalidLabel: z.string().max(200),
    sportsErrNameLabel: z.string().max(200),
    sportsErrHoursLabel: z.string().max(200),
    sportsErrPriceLabel: z.string().max(200),
    sportsErrImageLabel: z.string().max(200),
    sportsErrPeakLabel: z.string().max(200),
    sportsErrSlotLabel: z.string().max(200),
    sportsErrAdvanceLabel: z.string().max(200),
    sportsHasBookingsLabel: z.string().max(300),
    bookingsHeading: z.string().max(100),
    bookingsBody: z.string().max(300),
    bookingsEmptyLabel: z.string().max(200),
    bookingsEmptyFilterLabel: z.string().max(200),
    bookingsLoadFailedLabel: z.string().max(200),
    bookingsPendingLabel: z.string().max(50),
    bookingsPaidLabel: z.string().max(50),
    bookingsCancelledLabel: z.string().max(50),
    bookingsPlayerLabel: z.string().max(50),
    bookingsTotalLabel: z.string().max(50),
    bookingsPaidRowLabel: z.string().max(50),
    bookingsShutLabel: z.string().max(100),
    bookingsBalanceLabel: z.string().max(50),
    bookingsOrderLabel: z.string().max(50),
    bookingsPaymentsTitle: z.string().max(100),
    bookingsChargesTitle: z.string().max(100),
    bookingsChargesEmptyLabel: z.string().max(200),
    bookingsBackLabel: z.string().max(50),
    bookingsCancelLabel: z.string().max(50),
    bookingsCancelBody: z.string().max(300),
    bookingsCancelYesLabel: z.string().max(50),
    bookingsCancelNoLabel: z.string().max(50),
    bookingsCancelledTitle: z.string().max(100),
    bookingsOrderCancelLabel: z.string().max(50),
    bookingsOrderCancelBody: z.string().max(300),
    bookingsOrderCancelledTitle: z.string().max(100),
    bookingsFailedLabel: z.string().max(200),
    bookingsRestoreLabel: z.string().max(50),
    bookingsRestoreBody: z.string().max(300),
    bookingsRestoreYesLabel: z.string().max(50),
    bookingsRestoredTitle: z.string().max(100),
    bookingsRestoreTakenLabel: z.string().max(300),
    bookingsRestoreClosedLabel: z.string().max(300),
    bookingsRestoreElapsedLabel: z.string().max(300),
    bookingsRestoreGoneLabel: z.string().max(300),
    bookingsRefundDoneLabel: z.string().max(50),
    refundRecordLabel: z.string().max(100),
    refundAmountLabel: z.string().max(100),
    refundAmountHint: z.string().max(200),
    refundModeLabel: z.string().max(100),
    refundCashLabel: z.string().max(50),
    refundGPayLabel: z.string().max(50),
    refundNoteLabel: z.string().max(100),
    refundNotePlaceholder: z.string().max(100),
    refundSaveLabel: z.string().max(100),
    refundEditLabel: z.string().max(50),
    refundSavedTitle: z.string().max(100),
    refundErrLabel: z.string().max(200),
    recordOpenLabel: z.string().max(100),
    recordAmountLabel: z.string().max(100),
    recordAmountHint: z.string().max(200),
    recordCurrentLabel: z.string().max(50),
    recordModeLabel: z.string().max(100),
    recordConfirmLabel: z.string().max(100),
    recordCancelLabel: z.string().max(50),
    recordDoneTitle: z.string().max(200),
    recordFailedLabel: z.string().max(200),
    recordErrAmountLabel: z.string().max(300),
    manualLabel: z.string().max(100),
    manualHint: z.string().max(200),
    manualNameLabel: z.string().max(100),
    manualNameHint: z.string().max(200),
    manualNameRegisteredHint: z.string().max(200),
    manualNameWalkinHint: z.string().max(200),
    manualNameErr: z.string().max(200),
    manualPhoneLabel: z.string().max(100),
    manualPhoneErr: z.string().max(200),
    manualTotalLabel: z.string().max(50),
    manualConfirmLabel: z.string().max(100),
    manualDoneTitle: z.string().max(200),
    manualReceiptLabel: z.string().max(50),
    manualNewSaleLabel: z.string().max(50),
    manualSlotsLabel: z.string().max(50),
    manualFailedLabel: z.string().max(200),
    manualTakenLabel: z.string().max(200),
    manualEmptyLabel: z.string().max(200),
    manualFreeLabel: z.string().max(50),
    manualBookedLabel: z.string().max(50),
    manualHeldLabel: z.string().max(50),
    manualRemoveLabel: z.string().max(50),
    manualPayModeLabel: z.string().max(50),
    manualExtraAmountHint: z.string().max(100),
    manualExtraAddLabel: z.string().max(50),
    manualExtraPayPendingLabel: z.string().max(50),
    manualExtraPayCashLabel: z.string().max(50),
    manualExtraPayGpayLabel: z.string().max(50),
    manualExtrasPaidLabel: z.string().max(50),
    manualExtrasPendingLabel: z.string().max(50),
    manualCollectNowLabel: z.string().max(50),
    manualRegisteredLabel: z.string().max(50),
    manualWalkinLabel: z.string().max(50),
    manualLookupCheckingLabel: z.string().max(50),
    manualLookupFailedLabel: z.string().max(100),
    manualNoAccountHint: z.string().max(200),
    manualExtrasPhoneHint: z.string().max(200),
    manualPendingHint: z.string().max(200),
    manualExtrasMethodErr: z.string().max(200),
    slotTipBody: z.string().max(300),
    refundsTitleLabel: z.string().max(100),
    refundsEmptyLabel: z.string().max(200),
    refundsLoadingLabel: z.string().max(100),
    refundsPrevLabel: z.string().max(50),
    refundsNextLabel: z.string().max(50),
    refundsPaidRowLabel: z.string().max(50),
    bookingsDayElapsedLabel: z.string().max(300),
    bookingsDayInvalidLabel: z.string().max(300),
    bookingsDayBusyLabel: z.string().max(300),
    bookingsDayRetryLabel: z.string().max(300),
    bookingsCancelReasonLabel: z.string().max(100),
    bookingsCancelReasonPlaceholder: z.string().max(100),
    chargesAddTitle: z.string().max(100),
    chargesClosedLabel: z.string().max(50),
    chargesClosedNote: z.string().max(200),
    chargesLabelLabel: z.string().max(100),
    chargesLabelPlaceholder: z.string().max(100),
    chargesAmountLabel: z.string().max(100),
    chargesModeLabel: z.string().max(100),
    chargesModePendingLabel: z.string().max(100),
    chargesModeCashLabel: z.string().max(100),
    chargesModeOnlineLabel: z.string().max(100),
    chargesSaveLabel: z.string().max(100),
    chargesEditLabel: z.string().max(50),
    chargesSavedTitle: z.string().max(100),
    chargesErrLabel: z.string().max(200),
    chargesErrAmountLabel: z.string().max(200),
    chargesCancelLabel: z.string().max(50),
    chargesCancelConfirmBody: z.string().max(300),
    chargesKeepLabel: z.string().max(50),
    bookingsTabAllLabel: z.string().max(50),
    bookingsTabActiveLabel: z.string().max(50),
    bookingsTabCompletedLabel: z.string().max(50),
    bookingsFilterLabel: z.string().max(50),
    bookingsCalendarLabel: z.string().max(50),
    bookingsPrevMonthLabel: z.string().max(50),
    bookingsNextMonthLabel: z.string().max(50),
    bookingsPrevPageLabel: z.string().max(50),
    bookingsNextPageLabel: z.string().max(50),
    bookingsLoadingLabel: z.string().max(100),
    bookingsSearchLabel: z.string().max(50),
    bookingsSearchPlaceholder: z.string().max(50),
    bookingsCollapseLabel: z.string().max(50),
    bookingsExpandLabel: z.string().max(50),
    bookingsOrderExpandLabel: z.string().max(50),
    bookingsOrderCollapseLabel: z.string().max(50),
    bookingsOrderCounterLabel: z.string().max(50),
    bookingsOrderSlotsLabel: z.string().max(50),
    bookingsOrderFinalDueLabel: z.string().max(50),
    bookingsOrderChargesLabel: z.string().max(50),
    bookingsOrderRefundLabel: z.string().max(50),
    bookingsOrderTotalLabel: z.string().max(50),
    bookingsTruncatedLabel: z.string().max(300),
    bookingsOrderBalanceLabel: z.string().max(50),
    bookingsOrderOpenLabel: z.string().max(50),
    bookingsCashLabel: z.string().max(50),
    bookingsGpayLabel: z.string().max(50),
    bookingsOnlineLabel: z.string().max(50),
    bookingsOrderFormLabel: z.string().max(50),
    bookingsCustomerLabel: z.string().max(50),
    bookingsOrderOpenSlotLabel: z.string().max(50),
    bookingsOrderRestoreLabel: z.string().max(50),
    bookingsYearLabel: z.string().max(50),
    bookingsMonthPickerLabel: z.string().max(50),
    bookingsPrevYearLabel: z.string().max(50),
    bookingsNextYearLabel: z.string().max(50),
    logoutLabel: z.string().max(50),
    logoutToastTitle: z.string().max(100),
    logoutToastBody: z.string().max(200),
    integrations: z.object({
      heading: z.string().max(100),
      body: z.string().max(500),
      encryptionNote: z.string().max(300),
      revealHint: z.string().max(200),
      vaultWarning: z.string().max(300),
      lastSaved: z.string().max(50),
      never: z.string().max(50),
      saveLabel: z.string().max(50),
      savingLabel: z.string().max(50),
      importLabel: z.string().max(50),
      importingLabel: z.string().max(50),
      importedTitle: z.string().max(100),
      importedEmptyLabel: z.string().max(200),
      savedTitle: z.string().max(100),
      savedBody: z.string().max(200),
      failedLabel: z.string().max(200),
      testLabel: z.string().max(50),
      testingLabel: z.string().max(50),
      testOkTitle: z.string().max(100),
      testOkBody: z.string().max(200),
      testFailedTitle: z.string().max(100),
      testFailedBody: z.string().max(200),
      testHint: z.string().max(200),
      testMissingLabel: z.string().max(200),
      testNetworkLabel: z.string().max(200),
      testRejectedLabel: z.string().max(200),
      configuredLabel: z.string().max(50),
      environmentLabel: z.string().max(50),
      missingLabel: z.string().max(50),
      secretHint: z.string().max(200),
      clearLabel: z.string().max(50),
      clearPendingLabel: z.string().max(100),
      providerLabel: z.string().max(50),
      mockLabel: z.string().max(50),
      liveLabel: z.string().max(50),
      modeMockHint: z.string().max(200),
      modeLiveHint: z.string().max(200),
      modeSectionMockHint: z.string().max(300),
      modeSectionLiveHint: z.string().max(300),
      liveOnlyHint: z.string().max(300),
      emailServerHint: z.string().max(300),
      modeBlockedLabel: z.string().max(200),
      adapterPendingLabel: z.string().max(200),
      webhookUrlLabel: z.string().max(50),
      webhookUrlHint: z.string().max(300),
      copyLabel: z.string().max(50),
      copiedLabel: z.string().max(50),
      noTestLabel: z.string().max(200),
      tabs: z.object({
        payments: z.string().max(50),
        notifications: z.string().max(50),
        media: z.string().max(50),
        email: z.string().max(50),
      }),
      sections: z.object({
        payments: z.object({ title: z.string().max(100), body: z.string().max(300) }),
        notifications: z.object({ title: z.string().max(100), body: z.string().max(300) }),
        media: z.object({ title: z.string().max(100), body: z.string().max(300) }),
        email: z.object({ title: z.string().max(100), body: z.string().max(300) }),
      }),
      fields: z.object({
        keyId: z.string().max(100),
        keySecret: z.string().max(100),
        webhookSecret: z.string().max(100),
        adminPhone: z.string().max(100),
        token: z.string().max(100),
        phoneId: z.string().max(100),
        businessAccountId: z.string().max(100),
        otpTemplate: z.string().max(100),
        confirmationTemplate: z.string().max(100),
        templateLanguage: z.string().max(100),
        otpExpiry: z.string().max(100),
        publicKey: z.string().max(100),
        privateKey: z.string().max(100),
        urlEndpoint: z.string().max(100),
        accessKey: z.string().max(100),
        toEmail: z.string().max(100),
      }),
    }),
  }),
  money: z.object({
    heading: z.string().max(50),
    body: z.string().max(600),
    shownTitle: z.string().max(100),
    shownInLabel: z.string().max(200),
    shownOutLabel: z.string().max(200),
    shownExpectedLabel: z.string().max(200),
    shownOwedLabel: z.string().max(200),
    shownRefundsOwedLabel: z.string().max(200),
    calendarLabel: z.string().max(100),
    prevMonthLabel: z.string().max(50),
    nextMonthLabel: z.string().max(50),
    prevYearLabel: z.string().max(50),
    nextYearLabel: z.string().max(50),
    yearLabel: z.string().max(50),
    todayLabel: z.string().max(50),
    legendMatchedLabel: z.string().max(50),
    legendOwedLabel: z.string().max(50),
    legendGapLabel: z.string().max(50),
    inTitle: z.string().max(50),
    onlineLabel: z.string().max(50),
    cashLabel: z.string().max(50),
    gpayLabel: z.string().max(50),
    openTabLabel: z.string().max(100),
    settledLabel: z.string().max(100),
    outTitle: z.string().max(50),
    refundsLabel: z.string().max(100),
    expectedTitle: z.string().max(100),
    expectedPaidLabel: z.string().max(100),
    expectedSettledLabel: z.string().max(100),
    owedTitle: z.string().max(100),
    refundsOwedTitle: z.string().max(100),
    extrasTitle: z.string().max(100),
    owedShutLabel: z.string().max(200),
    gapOverLabel: z.string().max(300),
    gapUnderLabel: z.string().max(300),
    failedTitle: z.string().max(100),
    gapTitle: z.string().max(50),
    matchedLabel: z.string().max(200),
    gapLabel: z.string().max(200),
    statusPaidLabel: z.string().max(50),
    statusPendingLabel: z.string().max(50),
    statusCancelledLabel: z.string().max(50),
    statusRefundDoneLabel: z.string().max(50),
    emptyLabel: z.string().max(200),
    futureLabel: z.string().max(200),
    loadingLabel: z.string().max(100),
    failedLabel: z.string().max(200),
    retryLabel: z.string().max(50),
    slowDownLabel: z.string().max(200),
    countLabel: z.string().max(50),
    tableDetailsLabel: z.string().max(50),
    tablePlayerLabel: z.string().max(50),
    tableBookingLabel: z.string().max(50),
    tableStatusLabel: z.string().max(50),
    tableMethodLabel: z.string().max(50),
    tableRefundMethodLabel: z.string().max(50),
    tableExtraChargeLabel: z.string().max(50),
    tableTotalDueLabel: z.string().max(50),
    tableNoteLabel: z.string().max(50),
    tableOrderLabel: z.string().max(50),
    tableRoomLabel: z.string().max(50),
    manageBookingLabel: z.string().max(50),
    orderExpandLabel: z.string().max(50),
    orderCollapseLabel: z.string().max(50),
    orderSlotsLabel: z.string().max(50),
    orderWideLabel: z.string().max(50),
    tableTimeLabel: z.string().max(50),
    failedAttemptLabel: z.string().max(50),
    allLabel: z.string().max(50),
    noRowsLabel: z.string().max(200),
    totalLabel: z.string().max(50),
    paidLabel: z.string().max(50),
    dueLabel: z.string().max(50),
    recordedByLabel: z.string().max(50),
    settlesLabel: z.string().max(50),
    csvTitle: z.string().max(50),
    csvBody: z.string().max(300),
    csvScopeLabel: z.string().max(50),
    csvScopeHelp: z.string().max(200),
    csvDayLabel: z.string().max(50),
    csvMonthLabel: z.string().max(50),
    csvYearLabel: z.string().max(50),
    csvDayInputLabel: z.string().max(50),
    csvDayHelp: z.string().max(200),
    csvMonthInputLabel: z.string().max(50),
    csvMonthHelp: z.string().max(200),
    csvYearInputLabel: z.string().max(50),
    csvYearHelp: z.string().max(200),
    csvCurrentLabel: z.string().max(50),
    csvDownloadLabel: z.string().max(50),
    csvMakingLabel: z.string().max(50),
    csvFailedLabel: z.string().max(200),
    csvDoneLabel: z.string().max(200),
    pdfDownloadLabel: z.string().max(50),
    pdfMakingLabel: z.string().max(50),
    pdfDoneLabel: z.string().max(200),
  }),
  hero: z.object({ secondaryCtaLabel: z.string().max(50) }),
  about: z.object({
    carouselLabel: z.string().max(100),
    slidesLabel: z.string().max(50),
    showLabel: z.string().max(50),
    prevLabel: z.string().max(50),
    nextLabel: z.string().max(50),
  }),
  install: z.object({ title: z.string().max(50), caption: z.string().max(100) }),
  footer: z.object({
    linksHeading: z.string().max(50),
    contactHeading: z.string().max(50),
    socialHeading: z.string().max(50),
    directionsLabel: z.string().max(50),
    rightsLabel: z.string().max(50),
    address: z.string().max(300),
    socials: z
      .array(
        z.object({
          id: z.enum(['instagram', 'youtube', 'facebook']),
          label: z.string().max(50),
          href: z.string().url().max(500),
        }),
      )
      .min(1)
      .max(6),
  }),
  dashboard: z.object({
    eyebrow: z.string().max(50),
    heading: z.string().max(200),
    subheading: z.string().max(300),
    roleLabel: z.string().max(50),
    logoutLabel: z.string().max(50),
    logoutToastTitle: z.string().max(100),
    logoutToastBody: z.string().max(200),
    refreshLabel: z.string().max(50),
    refreshDoneTitle: z.string().max(100),
    refreshDoneBody: z.string().max(200),
    refreshFailedTitle: z.string().max(100),
    refreshFailedBody: z.string().max(200),
    courtsLabel: z.string().max(50),
    hoursLabel: z.string().max(50),
    advanceLabel: z.string().max(50),
    fromLabel: z.string().max(50),
    perSlotLabel: z.string().max(50),
    bookLabel: z.string().max(50),
    pendingTitle: z.string().max(100),
    pendingOrdersLabel: z.string().max(50),
    pendingEmptyLabel: z.string().max(200),
    pendingViewLabel: z.string().max(50),
    pickDateLabel: z.string().max(100),
    pickSlotLabel: z.string().max(100),
    twilightLabel: z.string().max(50),
    morningLabel: z.string().max(50),
    noonLabel: z.string().max(50),
    eveningLabel: z.string().max(50),
    peakLabel: z.string().max(50),
    popupCloseLabel: z.string().max(50),
    heldLabel: z.string().max(50),
    bookedLabel: z.string().max(50),
    pickedLabel: z.string().max(50),
    clearLabel: z.string().max(50),
    specialLabel: z.string().max(50),
    noSlotsLabel: z.string().max(200),
    nextDayLabel: z.string().max(50),
    loadFailedLabel: z.string().max(200),
    retryLabel: z.string().max(50),
    loadingLabel: z.string().max(100),
    closedLabel: z.string().max(50),
    backLabel: z.string().max(50),
    payOpenLabel: z.string().max(50),
    payTitle: z.string().max(100),
    payHelp: z.string().max(300),
    payAdvanceLabel: z.string().max(100),
    payAdvanceHint: z.string().max(300),
    payFullLabel: z.string().max(100),
    payFullHint: z.string().max(300),
    payTotalLabel: z.string().max(50),
    payNowLabel: z.string().max(50),
    payCloseLabel: z.string().max(50),
    payFailedLabel: z.string().max(200),
    payOrderLabel: z.string().max(50),
    payDoneLabel: z.string().max(300),
    payTestLabel: z.string().max(300),
    payMarkPaidLabel: z.string().max(50),
    payMarkFailedLabel: z.string().max(50),
    payPaidLabel: z.string().max(50),
    payPaymentFailedLabel: z.string().max(300),
    payTakenLabel: z.string().max(300),
    payElapsedLabel: z.string().max(300),
    payCancelLabel: z.string().max(50),
    payCancellingLabel: z.string().max(50),
    payCancelFailedLabel: z.string().max(300),
    payProcessingLabel: z.string().max(300),
    payTestModeHint: z.string().max(300),
    payBalanceLabel: z.string().max(50),
    payUnpaidTitle: z.string().max(50),
    payHoldLeftPost: z.string().max(200),
    payHoldExpiredTitle: z.string().max(100),
    payHoldExpiredBody: z.string().max(300),
  }),
  order: z.object({
    title: z.string().max(100),
    paidLabel: z.string().max(50),
    pendingLabel: z.string().max(50),
    cancelledLabel: z.string().max(50),
    refundDoneLabel: z.string().max(50),
    refundLabel: z.string().max(50),
    shutLabel: z.string().max(100),
    totalLabel: z.string().max(50),
    paidRowLabel: z.string().max(50),
    balanceLabel: z.string().max(50),
    orderLabel: z.string().max(50),
    payBalanceLabel: z.string().max(50),
    payAllHint: z.string().max(150),
    payUnpaidPre: z.string().max(100),
    payUnpaidPost: z.string().max(200),
    paymentsTitle: z.string().max(100),
    slotsHeading: z.string().max(100),
    totalBalanceLabel: z.string().max(50),
    cancelReasonLabel: z.string().max(50),
    slotsTotalLabel: z.string().max(50),
    slotsPaidLabel: z.string().max(50),
    extrasPaidLabel: z.string().max(50),
    totalCollectedLabel: z.string().max(50),
    notChargedLabel: z.string().max(50),
    keptLabel: z.string().max(50),
  }),
  profile: z.object({
    avatarHeading: z.string().max(100),
    avatarSaveLabel: z.string().max(100),
    avatarSavingLabel: z.string().max(100),
    avatarSavedTitle: z.string().max(100),
    avatarSavedBody: z.string().max(200),
    avatarBgHeading: z.string().max(100),
    detailsHeading: z.string().max(100),
    detailsBody: z.string().max(300),
    usernameLabel: z.string().max(100),
    usernamePlaceholder: z.string().max(100),
    emailLabel: z.string().max(100),
    emailPlaceholder: z.string().max(100),
    emailHint: z.string().max(200),
    emailInvalidLabel: z.string().max(200),
    emailTakenLabel: z.string().max(200),
    taglineLabel: z.string().max(100),
    taglinePlaceholder: z.string().max(100),
    detailsSaveLabel: z.string().max(100),
    detailsSavingLabel: z.string().max(100),
    detailsSavedTitle: z.string().max(100),
    detailsSavedBody: z.string().max(200),
    detailsRequiredLabel: z.string().max(100),
    detailsInvalidLabel: z.string().max(200),
    phoneHeading: z.string().max(100),
    phoneBody: z.string().max(300),
    currentPhoneLabel: z.string().max(100),
    newPhoneLabel: z.string().max(100),
    newPhonePlaceholder: z.string().max(100),
    sendCodeLabel: z.string().max(100),
    sendingCodeLabel: z.string().max(100),
    codeLabel: z.string().max(100),
    codePlaceholder: z.string().max(100),
    sentToLabel: z.string().max(100),
    verifyPhoneLabel: z.string().max(100),
    verifyingPhoneLabel: z.string().max(100),
    resendCodeLabel: z.string().max(100),
    resentCodeLabel: z.string().max(200),
    backLabel: z.string().max(100),
    slowDownLabel: z.string().max(200),
    invalidPhoneLabel: z.string().max(200),
    invalidCodeLabel: z.string().max(300),
    expiredCodeLabel: z.string().max(300),
    takenPhoneLabel: z.string().max(300),
    phoneSavedTitle: z.string().max(100),
    phoneSavedBody: z.string().max(200),
    securityHeading: z.string().max(100),
    securityBody: z.string().max(300),
    currentPasswordLabel: z.string().max(100),
    currentPasswordPlaceholder: z.string().max(100),
    newPasswordLabel: z.string().max(100),
    newPasswordPlaceholder: z.string().max(100),
    showPasswordLabel: z.string().max(100),
    hidePasswordLabel: z.string().max(100),
    passwordSaveLabel: z.string().max(100),
    passwordSavingLabel: z.string().max(100),
    passwordSavedTitle: z.string().max(100),
    passwordSavedBody: z.string().max(200),
    invalidCurrentLabel: z.string().max(300),
    invalidNewLabel: z.string().max(300),
    securityQuestionLabel: z.string().max(100),
    securityAnswerLabel: z.string().max(100),
    securityAnswerPlaceholder: z.string().max(100),
    securitySaveLabel: z.string().max(100),
    securitySavingLabel: z.string().max(100),
    securitySavedTitle: z.string().max(100),
    securitySavedBody: z.string().max(200),
    logoutHeading: z.string().max(100),
    logoutBody: z.string().max(300),
    loggingOutLabel: z.string().max(100),
    avatarBgOptions: z.array(
      z.object({
        id: z.string().max(30),
        label: z.string().max(50),
        swatch: z.string().max(30),
      }),
    ).min(1).max(8),
  }),
  stubs: z.object({
    login: z.object({ heading: z.string().max(200), body: z.string().max(500) }),
    pending: z.object({
      eyebrow: z.string().max(50),
      heading: z.string().max(200),
      body: z.string().max(500),
      owedTitle: z.string().max(100),
      toPayTitle: z.string().max(100),
      upcomingTitle: z.string().max(100),
      paidUpcomingTitle: z.string().max(100),
      shutTitle: z.string().max(100),
      ordersLabel: z.string().max(50),
      orderSingularLabel: z.string().max(50),
      slotSingularLabel: z.string().max(50),
      paidLabel: z.string().max(50),
      balanceLabel: z.string().max(50),
      historyTitle: z.string().max(100),
      cancelledLabel: z.string().max(50),
      refundDoneLabel: z.string().max(50),
      unpaidPre: z.string().max(100),
      unpaidPost: z.string().max(200),
      shutBadgeLabel: z.string().max(100),
      extrasPaidLabel: z.string().max(50),
      totalCollectedLabel: z.string().max(50),
      keptLabel: z.string().max(50),
      dueNowLabel: z.string().max(50),
      overdueLabel: z.string().max(50),
      paidInFullLabel: z.string().max(50),
      settledLabel: z.string().max(50),
      includesExtrasLabel: z.string().max(50),
      filterLabel: z.string().max(50),
      paidChipLabel: z.string().max(50),
      shutChipLabel: z.string().max(50),
      emptyToPayLabel: z.string().max(200),
      emptyPaidLabel: z.string().max(200),
      emptyShutLabel: z.string().max(200),
      emptyHistoryLabel: z.string().max(200),
    }),
    profile: z.object({ heading: z.string().max(200) }),
    notFound: z.object({
      eyebrow: z.string().max(50),
      heading: z.string().max(200),
      body: z.string().max(500),
      ctaLabel: z.string().max(100),
      navLabel: z.string().max(100),
    }),
  }),
  app: z.object({
    name: z.string().max(200),
    shortName: z.string().max(100),
    tagline: z.string().max(200),
    description: z.string().max(500),
  }),
})

// Form inputs (client → server boundary).

export const enquiryInputSchema = enquirySchema.omit({ id: true, createdAt: true })

export const enquiryStatusInputSchema = z.object({
  id: z.string().min(1),
  status: enquiryStatusSchema,
})

export const registerInputSchema = z.object({
  username: z.string().min(1).max(100).trim().regex(/^\S+$/, 'no-spaces'),
  phone: phoneSchema,
  email: z
    .union([z.literal(''), z.string().trim().toLowerCase().pipe(z.string().email().max(200))])
    .optional(),
  password: z.string().min(8).max(128),
  tagline: z.string().max(200).trim().default(''),
  securityQuestionId: z.string(),
  securityAnswer: z.string().min(1).max(200).trim(),
})

export const loginInputSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1).max(128),
})

export const adminLoginInputSchema = z.object({
  identifier: z.string().max(200).trim().min(1),
  password: z.string().min(1).max(128),
})

export const superAdminCreateInputSchema = z.object({
  username: z.string().trim().min(1).max(100),
  email: z.string().max(200).trim().toLowerCase().pipe(z.string().email()),
  password: z.string().min(8).max(128),
})

export const adminCreateInputSchema = z.object({
  username: z.string().trim().min(1).max(100),
  phone: phoneSchema,
  password: z.string().min(8).max(128),
})

const navigationHrefSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((value) => value.startsWith('/') && !value.startsWith('//') && !/\s/.test(value), 'internal-path')

export const navbarConfigInputSchema = z
  .object({
    venueName: z.string().trim().min(1).max(200),
    venueArea: z.string().trim().max(200),
    logoUrl: z
      .string()
      .trim()
      .min(1)
      .max(1_000_000)
      .refine(
        (value) =>
          value.startsWith('/') ||
          value.startsWith('https://') ||
          value.startsWith('data:image/'),
        'invalid-logo',
      ),
    links: z
      .array(
        z.object({
          href: navigationHrefSchema,
          label: z.string().trim().min(1).max(50),
        }),
      )
      .min(1)
      .max(8),
    loginLabel: z.string().trim().min(1).max(50),
    dashboardLabel: z.string().trim().min(1).max(50),
    menuOpenLabel: z.string().trim().min(1).max(50),
    menuCloseLabel: z.string().trim().min(1).max(50),
    skipLabel: z.string().trim().min(1).max(50),
    publicPagesLabel: z.string().trim().min(1).max(100),
    primaryLabel: z.string().trim().min(1).max(50),
    installTitle: z.string().trim().min(1).max(50),
    installCaption: z.string().trim().min(1).max(100),
  })
  .superRefine((value, ctx) => {
    const seen = new Set()
    value.links.forEach((link, index) => {
      if (seen.has(link.href)) {
        ctx.addIssue({
          code: 'custom',
          path: ['links', index, 'href'],
          message: 'duplicate-href',
        })
      }
      seen.add(link.href)
    })
  })

const socialIdSchema = z.enum(['instagram', 'youtube', 'facebook'])

export const footerConfigInputSchema = z
  .object({
    venueName: z.string().trim().min(1).max(200),
    venueArea: z.string().trim().max(200),
    logoUrl: z
      .string()
      .trim()
      .min(1)
      .max(1_000_000)
      .refine(
        (value) =>
          value.startsWith('/') ||
          value.startsWith('https://') ||
          value.startsWith('data:image/'),
        'invalid-logo',
      ),
    links: z
      .array(
        z.object({
          href: navigationHrefSchema,
          label: z.string().trim().min(1).max(50),
        }),
      )
      .min(1)
      .max(8),
    linksHeading: z.string().trim().min(1).max(50),
    contactHeading: z.string().trim().min(1).max(50),
    socialHeading: z.string().trim().min(1).max(50),
    directionsLabel: z.string().trim().min(1).max(50),
    rightsLabel: z.string().trim().min(1).max(50),
    address: z.string().trim().min(1).max(300),
    socials: z
      .array(
        z.object({
          id: socialIdSchema,
          label: z.string().trim().min(1).max(50),
          href: z.string().trim().url().max(500),
        }),
      )
      .min(1)
      .max(3),
  })
  .superRefine((value, ctx) => {
    const hrefs = new Set()
    value.links.forEach((link, index) => {
      if (hrefs.has(link.href)) {
        ctx.addIssue({ code: 'custom', path: ['links', index, 'href'], message: 'duplicate-href' })
      }
      hrefs.add(link.href)
    })
    const socials = new Set()
    value.socials.forEach((social, index) => {
      if (socials.has(social.id)) {
        ctx.addIssue({ code: 'custom', path: ['socials', index, 'id'], message: 'duplicate-social' })
      }
      socials.add(social.id)
    })
  })

export const playerCreateInputSchema = z.object({
  username: z.string().trim().min(1).max(100),
  phone: phoneSchema,
  email: z.string().trim().max(200).optional(),
  tagline: z.string().trim().max(200).optional(),
  password: z.string().min(8).max(128),
})

export const playerUpdateInputSchema = z.object({
  username: z.string().trim().min(1).max(100).optional(),
  phone: phoneSchema.optional(),
  email: z.string().trim().max(200).optional(),
  tagline: z.string().trim().max(200).optional(),
  password: z.string().min(8).max(128).optional(),
  avatarId: z.string().trim().min(1).max(50).nullable().optional(),
  avatarBg: z.string().trim().min(1).max(30).nullable().optional(),
})

export const profileDetailsInputSchema = z.object({
  username: z.string().min(1).max(100).trim().regex(/^\S+$/, 'no-spaces'),
  email: z
    .union([z.literal(''), z.string().trim().toLowerCase().pipe(z.string().email().max(200))])
    .optional(),
  tagline: z.string().max(200).trim().default(''),
})

export const profilePasswordInputSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
})

export const profileSecurityInputSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  securityQuestionId: z.string().min(1).max(50),
  securityAnswer: z.string().min(1).max(200).trim(),
})

// Staff sport write (add + edit share it; the slug is server-derived on
// add and immutable after — courts point at it).
export const sportWriteInputSchema = z
  .object({
    name: z.string().min(1).max(100).trim(),
    description: z.string().max(1000).trim().default(''),
    image: z.string().trim().max(500).nullable().default(null),
    open: timeHHMM,
    close: timeHHMM,
    slotLengthMinutes: z.number().int().min(15).max(240),
    advancePercent: z.number().min(0).max(100).nullable().default(null),
    basePricePaise: paiseSchema,
    peakStart: timeHHMM.nullable().default(null),
    peakEnd: timeHHMM.nullable().default(null),
    peakPricePaise: paiseSchema.nullable().default(null),
  })
  .refine((v) => v.open !== v.close, { message: 'hours-must-differ' })
  .refine((v) => (v.peakStart === null) === (v.peakEnd === null), {
    message: 'peak-window-needs-both-ends',
  })
  .refine((v) => v.peakStart === null || v.peakStart !== v.peakEnd, {
    message: 'peak-window-must-differ',
  })
  // The peak window is a pricing rule, never a limit — it must sit
  // inside the sport's operating hours (same-day windows only).
  .refine((v) => v.peakStart === null || (v.peakStart >= v.open && v.peakEnd <= v.close && v.peakStart < v.peakEnd), {
    message: 'peak-window-outside-hours',
  })

// Staff court write (add + edit share it; the id is server-derived on
// add and immutable after — bookings and slot prices point at it).
export const courtWriteInputSchema = z.object({
  sportId: z.string().min(1).max(100),
  name: z.string().min(1).max(100).trim(),
  basePricePaise: paiseSchema.nullable().default(null),
  advancePercent: z.number().min(0).max(100).nullable().default(null),
  slotLengthMinutes: z.number().int().min(15).max(240).nullable().default(null),
  peakPricePaise: paiseSchema.nullable().default(null),
})

export const otpInputSchema = z.object({
  phone: phoneSchema,
  otp: z.string().length(6),
})

export const recoveryStartSchema = z.object({
  phone: phoneSchema,
})

export const recoveryResetSchema = z.object({
  phone: phoneSchema,
  answer: z.string().min(1).max(200).trim(),
  newPassword: z.string().min(8).max(128),
})
