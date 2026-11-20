// Mock Events page content. All events copy lives here; JSX never holds literals.
//
// Sections render ONLY when they hold events — an empty Ongoing list hides
// the whole Ongoing block. Each event carries its own cover + photo set;
// the gallery opens ONLY that event's photos.
// Images + names below are SAMPLES on owner order; swap for real fixtures.

export const eventsPage = {
  eyebrow: 'Events',
  heading: 'Events at Saif Sports.',
  subheading: 'Tournaments and match nights hosted on our turf.',
  emptyLabel: 'Nothing here right now — check back soon.',
  hire: {
    heading: 'Rent the turf for your event.',
    body: 'Tournaments, school fixtures, birthday matches. The full ground, set up the way you need it — tell us the occasion.',
    ctaLabel: 'Enquire about events',
  },
  gallery: {
    closeLabel: 'Close gallery',
    prevLabel: 'Previous photo',
    nextLabel: 'Next photo',
    viewLabel: 'View',
  },
  sections: [
    {
      id: 'ongoing',
      heading: 'Ongoing events',
      items: [
        {
          id: 'league-nights',
          name: 'Floodlit League Nights',
          date: 'Nov 14 – 16',
          details:
            'Open league games under the floodlights. Walk in, get sorted into a side, and play the night out.',
          photos: [
            {
              image: '/home-images/portrait-2.jpeg',
              caption: 'Under the lights',
            },
            {
              image: '/home-images/confirm.jpeg',
              caption: 'Booked and confirmed',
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
          date: 'Dec 20 – 21',
          details:
            'A weekend 7-a-side football tournament on the full turf. Group games Saturday, knockouts Sunday under the lights.',
          photos: [
            {
              image: '/about-images/landscape-2.jpeg',
              caption: 'Match night under the lights',
            },
            {
              image: '/home-images/gear.jpeg',
              caption: 'Kitted up before kickoff',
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
            'An open friendly evening — mixed sides, short games, and a full house around the turf till late.',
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
