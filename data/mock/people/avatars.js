// Mock built-in avatars. Shape mirrors the `avatars` collection.
// Fighter set: 14 transparent game-art portraits (video-game select style,
// backgrounds stripped). Files live in public/avatars/fighter-01..14.webp.

const defs = [
  ['avatar-1', 'Cricket captain'],
  ['avatar-2', 'Football striker'],
  ['avatar-3', 'Badminton ace'],
  ['avatar-4', 'Veteran coach'],
  ['avatar-5', 'Speedster sprinter'],
  ['avatar-6', 'Goalkeeper wall'],
  ['avatar-7', 'Sikh warrior cricketer'],
  ['avatar-8', 'Tennis trickster'],
  ['avatar-9', 'Badminton queen'],
  ['avatar-10', 'Woman sprinter'],
  ['avatar-11', 'Woman cricket star'],
  ['avatar-12', 'Woman football captain'],
  ['avatar-13', 'Tennis ace'],
  ['avatar-14', 'Woman boxer'],
]

export const avatars = defs.map(([id, alt], i) => ({
  id,
  path: `/avatars/fighter-${String(i + 1).padStart(2, '0')}.webp`,
  alt,
}))
