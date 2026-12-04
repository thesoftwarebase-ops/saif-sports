// Mock About page content. All About copy lives here; JSX never holds literals.

export const aboutHero = {
  eyebrow: 'About Saif Sports',
  pre: 'Where Thanjavur',
  post: 'every evening.',
  subheading:
    'A full-size turf for cricket and football off Railway Station Road, plus indoor badminton courts. Walk in any evening and you will find a game.',
  slideSeconds: 7,
  slides: [
    {
      id: 'turf-evening',
      caption: 'Turf evenings',
      accent: 'plays under lights',
      image: '/about-images/landscape-2.jpeg',
    },
    {
      id: 'indoor-courts',
      caption: 'Indoor courts',
      accent: 'trains indoors',
      image: '/about-images/landscape-1.jpeg',
    },
  ],
}

export const aboutOwner = {
  eyebrow: 'The Owner Of Saif Sports',
  // Placeholder voice for layout only — replace with Mr MK's real words.
  quote:
    'I built this ground so Thanjavur always has somewhere to play. Come any evening — the lights stay on.',
  name: 'Mr MK',
  image: '/about-images/owner.png',
  imageAlt: 'Mr MK holding a bat on the Saif Sports turf',
}

export const aboutFaq = {
  eyebrow: 'Good to know',
  heading: 'Questions, answered.',
  accent: 'answered.',
  items: [
    {
      id: 'walk-in',
      q: 'Do I need to book, or can I just walk in?',
      a: 'Both work. Walk in any evening for a look or a game if a slot is free — or book online and the ground is guaranteed yours.',
    },
    {
      id: 'first-game',
      q: 'What should I bring for my first game?',
      a: 'Just yourself and sports shoes. Everything else — gear, water, a proper pitch — is already here.',
    },
    {
      id: 'gear',
      q: 'Do you rent gear?',
      a: 'Yes. Bats and equipment are available at the venue and added to your booking.',
    },
    {
      id: 'where',
      q: 'Where exactly is the turf?',
      a: 'On Railway Station Road near Anjuman, Ayyampettai. Follow the directions in the footer and you will land at the gate.',
    },
    {
      id: 'pay',
      q: 'How do I pay?',
      a: 'Online, at booking time — an advance or the full amount. Your confirmation lands on WhatsApp the moment you pay.',
    },
  ],
}

export const aboutCloser = {
  heading: 'Seen enough?',
  body: 'Come walk the turf, or book your first game online.',
  ctaLabel: 'Book a Slot',
}

export const aboutVideo = {
  eyebrow: 'Inside the turf',
  heading: 'A minute inside Saif Sports.',
  accent: 'minute',
  body: 'The ground, the courts, the evenings — explained in one short walkthrough. Press play when ready; it stays paused until you do.',
  points: [
    'Full-size turf under floodlights',
    'Indoor badminton courts',
    'Evenings built for regulars',
  ],
  video: {
    src: '/videos/about/about-portrait-video.mp4',
  },
  videoLabel: 'Saif Sports turf walkthrough video',
  playLabel: 'Play',
  pauseLabel: 'Pause',
  muteLabel: 'Mute',
  unmuteLabel: 'Unmute',
  seekLabel: 'Seek video',
}
