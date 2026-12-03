import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

// Transparent icons: the logo has no background, and none is added.
// (Launchers composite transparency themselves; iOS shows black behind
// apple-touch-icon — that is OS behavior, not something to fix in the file.)

const root = path.resolve(import.meta.dirname, '..')
const logo = path.join(root, 'public', 'logo.png')
const outDir = path.join(root, 'public', 'icons')
fs.mkdirSync(outDir, { recursive: true })

async function icon(size, name) {
  await sharp(logo).resize(size, size, { fit: 'contain' }).png().toFile(path.join(outDir, name))
  console.log('wrote', name)
}

await icon(192, 'saif-sports-192.png')
await icon(512, 'saif-sports-512.png')
await icon(512, 'saif-sports-512-maskable.png')
await sharp(logo)
  .resize(180, 180, { fit: 'contain' })
  .png()
  .toFile(path.join(root, 'public', 'apple-touch-icon-saif-sports.png'))
console.log('wrote apple-touch-icon-saif-sports.png')
