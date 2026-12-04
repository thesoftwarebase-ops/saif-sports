// Mock Events page content. All events copy lives here; JSX never holds literals.
//
// Sections render ONLY when they hold events â€” an empty Ongoing list hides
// the whole Ongoing block. Each event carries its own cover + photo set;
// the gallery opens ONLY that event's photos. Every event also carries
// exactly three short reels (10 seconds max) above its photo count.
// Images + names below are SAMPLES on owner order; swap for real fixtures.

export const eventsPage = {
  eyebrow: 'Events',
  heading: 'Events at Saif Sports.',
  subheading: 'Tournaments and match nights hosted on our turf.',
  emptyLabel: 'Nothing here right now â€” check back soon.',
  hire: {
    heading: 'Rent the turf for your event.',
    body: 'Tournaments, school fixtures, birthday matches. The full ground, set up the way you need it â€” tell us the occasion.',
    ctaLabel: 'Enquire about events',
  },
  gallery: {
    closeLabel: 'Close gallery',
    prevLabel: 'Previous photo',
    nextLabel: 'Next photo',
    viewLabel: 'View',
    videosLabel: 'Videos',
    photosLabel: 'Photos',
    playLabel: 'Play video',
    videoLimitLabel: '10 seconds max',
    prevVideoLabel: 'Previous video',
    nextVideoLabel: 'Next video',
    prevEventLabel: 'Previous event',
    nextEventLabel: 'Next event',
    secondsLabel: 's',
  },
  sections: [
    {
      id: 'ongoing',
      heading: 'Ongoing events',
      items: [
        {
          id: 'league-nights',
          name: 'Floodlit League Nights',
          date: 'Nov 14 â€“ 16',
          details:
            'Open league games under the floodlights. Walk in, get sorted into a side, and play the night out.',
          videos: [
            {
              id: 'league-nights-video-1',
              src: '/videos/landscape-video-2.mp4',
              caption: 'Floodlit action',
              duration: 5.26,
            },
            {
              id: 'league-nights-video-2',
              src: '/videos/landscape-video-2.mp4',
              caption: 'Match-night energy',
              duration: 5.26,
            },
            {
              id: 'league-nights-video-3',
              src: '/videos/landscape-video-2.mp4',
              caption: 'Final whistle',
              duration: 5.26,
            },
          ],
          photos: [
            {
              image: '/home-images/portrait-2.jpeg',
              caption: 'Under the lights',
            },
            {
              image: '/home-images/confirm.jpeg',
              caption: 'Booked and confirmed',
            },
            {
              image: '/home-images/portrait-1.jpeg',
              caption: 'The turf at dusk',
            },
            {
              image: '/home-images/gear.jpeg',
              caption: 'Gear ready',
            },
            {
              image: '/home-images/walk-in.jpeg',
              caption: 'First-timers on the sideline',
            },
            {
              image: '/about-images/landscape-1.jpeg',
              caption: 'Crowd on the sideline',
            },
          ],
        },
      ],
    },
    {
      id: 'upcoming',
      heading: 'Upcoming events',
      items: [
        {
          id: 'monsoon-cup',
          name: 'Monsoon Turf Cup',
          date: 'Dec 20 â€“ 21',
          details:
            'A weekend 7-a-side football tournament on the full turf. Group games Saturday, knockouts Sunday under the lights.',
          videos: [
            {
              id: 'monsoon-cup-video-1',
              src: '/videos/landscape-video-2.mp4',
              caption: 'Cup-weekend build-up',
              duration: 5.26,
            },
            {
              id: 'monsoon-cup-video-2',
              src: '/videos/landscape-video-2.mp4',
              caption: 'Under the floodlights',
              duration: 5.26,
            },
            {
              id: 'monsoon-cup-video-3',
              src: '/videos/landscape-video-2.mp4',
              caption: 'Knockout night',
              duration: 5.26,
            },
          ],
          photos: [
            {
              image: '/about-images/landscape-2.jpeg',
              caption: 'Match night under the lights',
            },
            {
              image: '/home-images/gear.jpeg',
              caption: 'Kitted up before kickoff',
            },
            {
              image: '/home-images/portrait-2.jpeg',
              caption: 'The turf after rain',
            },
            {
              image: '/home-images/confirm.jpeg',
              caption: 'Booked and confirmed',
            },
            {
              image: '/home-images/walk-in.jpeg',
              caption: 'Teams arriving',
            },
            {
              image: '/about-images/landscape-1.jpeg',
              caption: 'Finals day',
            },
          ],
        },
      ],
    },
    {
      id: 'past',
      heading: 'Past events',
      items: [
        {
          id: 'floodlit-friendly',
          name: 'Floodlit Friendly Cup',
          date: 'Nov 2',
          details:
            'An open friendly evening â€” mixed sides, short games, and a full house around the turf till late.',
          videos: [
            {
              id: 'floodlit-friendly-video-1',
              src: '/videos/landscape-video-2.mp4',
              caption: 'The friendly opener',
              duration: 5.26,
            },
            {
              id: 'floodlit-friendly-video-2',
              src: '/videos/landscape-video-2.mp4',
              caption: 'Short games, big crowd',
              duration: 5.26,
            },
            {
              id: 'floodlit-friendly-video-3',
              src: '/videos/landscape-video-2.mp4',
              caption: 'Lights out',
              duration: 5.26,
            },
          ],
          photos: [
            {
              image: '/about-images/landscape-1.jpeg',
              caption: 'The ground on finals day',
            },
            {
              image: '/home-images/walk-in.jpeg',
              caption: 'First-timers who stayed',
            },
            {
              image: '/home-images/confirm.jpeg',
              caption: 'Booked and confirmed',
            },
            {
              image: '/home-images/portrait-2.jpeg',
              caption: 'Floodlights on',
            },
            {
              image: '/home-images/gear.jpeg',
              caption: 'Gear on the sideline',
            },
            {
              image: '/about-images/landscape-2.jpeg',
              caption: 'The full house',
            },
          ],
        },
      ],
    },
  ],
  closer: {
    heading: 'Meanwhile, the turf is open.',
    body: 'Book a slot and play tonight.',
    ctaLabel: 'Book a Slot',
  },
}

// Default media for newly created events. New events start complete â€” three
// short reels and a six-photo gallery â€” so the admin can save an event without
// hunting for media first.
const defaultSeed = eventsPage.sections[0].items[0]
export const eventsDefaultVideos = defaultSeed.videos.map((video) => ({ ...video }))
export const eventsDefaultPhotos = defaultSeed.photos.map((photo) => ({ ...photo }))
