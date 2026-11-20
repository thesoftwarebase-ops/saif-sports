// Mock home page content. All home copy lives here; JSX never holds literals.
// `slides` drive the video hero carousel. Videos are null until the owner
// supplies real turf clips — the hero renders poster gradients meanwhile.

export const homeSlideSeconds = 10

export const homeHero = {
  eyebrow: 'Saif Sports Club · Thanjavur',
  pre: 'Play under the',
  post: 'at Saif Sports',
  subheading:
    'Thanjavur’s home for cricket, football and badminton — book online, walk in, play.',
  ctaLabel: 'Book a Slot',
  carouselLabel: 'Saif Sports highlights',
  highlightsLabel: 'Highlights',
  showLabel: 'Show',
  prevLabel: 'Previous highlight',
  nextLabel: 'Next highlight',
  slides: [
    {
      id: 'floodlit-nights',
      caption: 'Floodlit Nights',
      accent: 'lights',
      poster: null,
      videoWebm: null,
      videoMp4: '/videos/landscape-video-2.mp4',
    },
    {
      id: 'match-days',
      caption: 'Match Days',
      accent: 'glory',
      poster: null,
      videoWebm: null,
      videoMp4: '/videos/landscape-video-1.mp4',
    },
  ],
}

export const homeSections = {
  experience: {
    id: 'experience',
    eyebrow: 'The ground',
    heading: 'Floodlights on. Game on.',
    accent: 'Game',
    body: 'A full-size turf for cricket and football, and indoor courts for badminton — kept match-ready for every evening.',
    image: "/home-images/portrait-2.jpeg",
    label: 'Match evenings',
    ctaLabel: 'Our story →',
    points: [
      'Full-size turf for cricket and football',
      'Indoor courts for badminton',
      'Kept match-ready, every evening',
    ],
  },
  stepsMeta: {
    eyebrow: 'Booking',
    heading: 'Playing here is easy',
    accent: 'easy',
    ctaLabel: 'Start booking →',
  },
  testimonialsMeta: {
    heading: 'Loved by players all around',
    mention: '@Saif Sports Club',
  },
  firstVisit: {
    eyebrow: 'First visit',
    heading: 'New here? You are one game away.',
    accent: 'one game away.',
    body: 'Everything is arranged before you arrive. Just show up ready to play.',
    points: [
      {
        id: 'walk-in',
        heading: 'Walk-ins welcome',
        accent: 'welcome',
        body: 'Drop by for a look, or book ahead online. Either way, the ground is ready.',
        image: '/home-images/walk-in.jpeg',
      },
      {
        id: 'gear',
        heading: 'Gear on rent',
        accent: 'rent',
        body: 'Bats and equipment waiting at the venue, added to your booking.',
        image: '/home-images/gear.jpeg',
      },
      {
        id: 'confirm',
        heading: 'Confirmed instantly',
        accent: 'instantly',
        body: 'Your booking confirmation lands on WhatsApp the moment you pay.',
        image: '/home-images/confirm.jpeg',
      },
    ],
    ctaLabel: 'Book your first game',
  },
  steps: [
    {
      id: 'step-1',
      heading: 'Pick your game',
      body: 'Cricket, football or badminton — one game per booking.',
    },
    {
      id: 'step-2',
      heading: 'Choose your day',
      body: 'Book any day in the week ahead.',
    },
    {
      id: 'step-3',
      heading: 'Pay online',
      body: 'Pay your way and get instant confirmation on WhatsApp.',
    },
  ],
  visit: {
    id: 'visit',
    eyebrow: 'Visit',
    heading: 'Find us under the lights',
    body: 'Walk in for a look, or book ahead online. Either way, the ground is ready.',
    enquiryCtaLabel: 'Enquire',
  },
  closer: {
    id: 'closer',
    heading: 'Ready to play?',
    body: 'Your game is one tap away.',
    ctaLabel: 'Book a Slot',
  },
}
