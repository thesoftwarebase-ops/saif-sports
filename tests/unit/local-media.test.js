import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import {
  MEDIA_REF_COLLECTIONS,
  VARIANT_WIDTHS,
  collectLocalMediaPaths,
  contentTypeFor,
  deleteLocalMedia,
  parseRangeHeader,
  resolveMediaFile,
  safeSegments,
  sha256,
  skipsVariants,
  uploadsRoot,
  writeLocalMedia,
} from '@/lib/local-media.js'

describe('local media path + range helpers', () => {
  it('normalises safe path segments and rejects traversal or dotfiles', () => {
    expect(safeSegments('/saif-sports/about/hero')).toEqual(['saif-sports', 'about', 'hero'])
    expect(safeSegments(['saif-sports', 'about'])).toEqual(['saif-sports', 'about'])
    expect(safeSegments(['..', 'etc'])).toBeNull()
    expect(safeSegments(['%2e%2e', 'etc'])).toBeNull()
    expect(safeSegments(['.migration-backups'])).toBeNull()
    expect(safeSegments(['a\\b'])).toBeNull()
    expect(safeSegments(['a/b'])).toBeNull()
    expect(safeSegments(['bad name.png'])).toBeNull()
    expect(safeSegments([])).toBeNull()
    expect(safeSegments(null)).toBeNull()
  })

  it('resolves files under the uploads root only', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'saif-media-'))
    const previous = process.env.UPLOADS_DIR
    process.env.UPLOADS_DIR = tmp
    try {
      const file = resolveMediaFile(['saif-sports', 'about', 'hero', 'x.webp'])
      expect(file.abs).toBe(path.join(tmp, 'saif-sports', 'about', 'hero', 'x.webp'))
      expect(file.rel).toBe('saif-sports/about/hero/x.webp')
      expect(resolveMediaFile(['..', 'x.webp'])).toBeNull()
      expect(resolveMediaFile(['.migration-backups', 'backup.json'])).toBeNull()
    } finally {
      if (previous === undefined) delete process.env.UPLOADS_DIR
      else process.env.UPLOADS_DIR = previous
      await fs.rm(tmp, { recursive: true, force: true })
    }
  })

  it('defaults the uploads root to <cwd>/uploads', () => {
    const previous = process.env.UPLOADS_DIR
    delete process.env.UPLOADS_DIR
    try {
      expect(uploadsRoot()).toBe(path.resolve(process.cwd(), 'uploads'))
    } finally {
      if (previous !== undefined) process.env.UPLOADS_DIR = previous
    }
  })

  it('maps extensions to MIME types', () => {
    expect(contentTypeFor('a/b/c.jpg')).toBe('image/jpeg')
    expect(contentTypeFor('a/b/c.webp')).toBe('image/webp')
    expect(contentTypeFor('a/b/c.mp4')).toBe('video/mp4')
    expect(contentTypeFor('a/b/c.svg')).toBe('image/svg+xml')
    expect(contentTypeFor('a/b/c.unknown')).toBe('application/octet-stream')
  })

  it('parses single byte ranges for video seeking', () => {
    expect(parseRangeHeader('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 })
    expect(parseRangeHeader('bytes=500-', 1000)).toEqual({ start: 500, end: 999 })
    expect(parseRangeHeader('bytes=-200', 1000)).toEqual({ start: 800, end: 999 })
    expect(parseRangeHeader('bytes=-5000', 1000)).toEqual({ start: 0, end: 999 })
    expect(parseRangeHeader('bytes=900-2000', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseRangeHeader('bytes=1000-', 1000)).toBe('invalid')
    expect(parseRangeHeader('bytes=200-100', 1000)).toBe('invalid')
    expect(parseRangeHeader('bytes=-0', 1000)).toBe('invalid')
    expect(parseRangeHeader('bytes=abc', 1000)).toBeNull()
    expect(parseRangeHeader('items=0-10', 1000)).toBeNull()
    expect(parseRangeHeader('', 1000)).toBeNull()
    expect(parseRangeHeader('bytes=0-10', 0)).toBeNull()
  })

  it('computes SHA-256 digests', () => {
    expect(sha256(Buffer.from('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    )
  })

  it('collects unique local /media paths and ignores external, data and unsafe values', () => {
    const paths = collectLocalMediaPaths({
      hero: {
        image: '/media/saif-sports/home/hero/a.webp?v=123',
        video: '/media/saif-sports/home/hero/b.mp4#t=2',
        external: 'https://ik.imagekit.io/thesoftwarebase/saif-sports/home/hero/c.jpg?updatedAt=1',
        data: 'data:image/png;base64,AAAA',
        avatar: '/avatars/a.png',
        logo: '/saif-sports-logo.png',
      },
      list: [
        '/media/saif-sports/home/hero/a.webp?v=999',
        '/media/../escape.png',
        '/media/.hidden/a.png',
        '/media/',
        'not a url',
      ],
      nested: { deep: '/media/saif-sports/sports/c.png' },
      ignored: [null, 42, new Date(0), Buffer.from('/media/saif-sports/not-scanned.png')],
    })
    expect([...paths].sort()).toEqual([
      'saif-sports/home/hero/a.webp',
      'saif-sports/home/hero/b.mp4',
      'saif-sports/sports/c.png',
    ])
    expect(collectLocalMediaPaths(null).size).toBe(0)
    expect([...MEDIA_REF_COLLECTIONS]).toEqual(['siteContent', 'sports', 'settings'])
  })
})

describe('local media storage + variants', () => {
  let tmp
  let previous

  beforeEach(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'saif-media-'))
    previous = process.env.UPLOADS_DIR
    process.env.UPLOADS_DIR = tmp
  })

  afterEach(async () => {
    if (previous === undefined) delete process.env.UPLOADS_DIR
    else process.env.UPLOADS_DIR = previous
    await fs.rm(tmp, { recursive: true, force: true })
  })

  it('stores the original untouched and writes capped 400/800/1200 WebP variants', async () => {
    const bytes = await sharp({
      create: {
        width: 500,
        height: 300,
        channels: 3,
        background: { r: 190, g: 40, b: 40 },
      },
    })
      .png()
      .toBuffer()

    const saved = await writeLocalMedia({
      bytes,
      fileName: 'sample-20260101010101.png',
      folder: '/saif-sports/test',
      kind: 'image',
      version: '1234',
    })

    expect(saved).toMatchObject({
      fileId: 'saif-sports/test/sample-20260101010101.png',
      path: '/saif-sports/test/sample-20260101010101.png',
      url: '/media/saif-sports/test/sample-20260101010101.png?v=1234',
      local: true,
      variants: VARIANT_WIDTHS,
    })

    const dir = path.join(tmp, 'saif-sports', 'test')
    const original = await fs.readFile(path.join(dir, 'sample-20260101010101.png'))
    expect(original.equals(bytes)).toBe(true)

    const expectedWidths = { 400: 400, 800: 500, 1200: 500 }
    for (const width of VARIANT_WIDTHS) {
      const variant = path.join(dir, `sample-20260101010101-${width}.webp`)
      const meta = await sharp(await fs.readFile(variant)).metadata()
      expect(meta.format).toBe('webp')
      expect(meta.width).toBe(expectedWidths[width])
    }
  })

  it('keeps videos byte-identical with no variants', async () => {
    const bytes = Buffer.from('not-a-real-mp4-but-stored-as-is')
    const saved = await writeLocalMedia({
      bytes,
      fileName: 'clip-20260101010101.mp4',
      folder: '/saif-sports/about/videos',
      kind: 'video',
      version: '99',
    })
    expect(saved.url).toBe('/media/saif-sports/about/videos/clip-20260101010101.mp4?v=99')
    expect(saved.variants).toEqual([])
    const dir = path.join(tmp, 'saif-sports', 'about', 'videos')
    expect((await fs.readFile(path.join(dir, 'clip-20260101010101.mp4'))).equals(bytes)).toBe(true)
    const files = (await fs.readdir(dir)).sort()
    expect(files).toEqual(['clip-20260101010101.mp4'])
  })

  it('skips variants for SVG and GIF uploads', async () => {
    for (const [fileName, bytes] of [
      ['logo.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
      ['anim.gif', Buffer.from('GIF89a')],
    ]) {
      const saved = await writeLocalMedia({
        bytes,
        fileName,
        folder: '/saif-sports/site',
        kind: 'image',
        version: '5',
      })
      expect(saved.variants).toEqual([])
    }
    const files = await fs.readdir(path.join(tmp, 'saif-sports', 'site'))
    expect(files.sort()).toEqual(['anim.gif', 'logo.svg'])
  })

  it('rejects unsafe file names and folders', async () => {
    await expect(
      writeLocalMedia({
        bytes: Buffer.from('x'),
        fileName: '../escape.png',
        folder: '/saif-sports/test',
      })
    ).rejects.toThrow('Invalid local media path.')
    await expect(
      writeLocalMedia({
        bytes: Buffer.from('x'),
        fileName: 'file.png',
        folder: '/.migration-backups',
      })
    ).rejects.toThrow('Invalid local media path.')
  })

  it('skips variants for SVG, GIF and every supported video extension', () => {
    for (const name of ['logo.svg', 'anim.gif', 'clip.mp4', 'clip.webm', 'clip.mov', 'clip.ogv', 'clip.ogg', 'clip.3gp', 'clip.mpg', 'clip.mpeg']) {
      expect(skipsVariants(name)).toBe(true)
      expect(skipsVariants(`saif-sports/about/videos/${name}`)).toBe(true)
    }
    expect(skipsVariants('photo.webp')).toBe(false)
    expect(skipsVariants('photo.jpg')).toBe(false)
    expect(skipsVariants('photo.png', 'video')).toBe(true)
  })

  it('does not write or overwrite anything when an image cannot be decoded', async () => {
    const dir = path.join(tmp, 'saif-sports', 'branding')
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, 'brand-logo.webp'), 'old-original')
    await fs.writeFile(path.join(dir, 'brand-logo-400.webp'), 'old-400')
    await expect(
      writeLocalMedia({
        bytes: Buffer.from('not-an-image'),
        fileName: 'brand-logo.webp',
        folder: '/saif-sports/branding',
        version: '2',
      })
    ).rejects.toThrow()
    expect(await fs.readFile(path.join(dir, 'brand-logo.webp'), 'utf8')).toBe('old-original')
    expect(await fs.readFile(path.join(dir, 'brand-logo-400.webp'), 'utf8')).toBe('old-400')
    expect((await fs.readdir(dir)).sort()).toEqual(['brand-logo-400.webp', 'brand-logo.webp'])

    await expect(
      writeLocalMedia({
        bytes: Buffer.from('not-an-image'),
        fileName: 'brand-new-20260101010101.webp',
        folder: '/saif-sports/branding',
        version: '3',
      })
    ).rejects.toThrow()
    expect((await fs.readdir(dir)).sort()).toEqual(['brand-logo-400.webp', 'brand-logo.webp'])
  })

  it('overwrites a fixed-name logo and its variants in place', async () => {
    const first = await sharp({
      create: { width: 300, height: 300, channels: 3, background: { r: 255, g: 0, b: 0 } },
    })
      .webp()
      .toBuffer()
    const second = await sharp({
      create: { width: 600, height: 600, channels: 3, background: { r: 0, g: 0, b: 255 } },
    })
      .webp()
      .toBuffer()
    await writeLocalMedia({
      bytes: first,
      fileName: 'brand-logo.webp',
      folder: '/saif-sports/branding',
      version: '1',
    })
    const replaced = await writeLocalMedia({
      bytes: second,
      fileName: 'brand-logo.webp',
      folder: '/saif-sports/branding',
      version: '2',
    })
    expect(replaced.url).toBe('/media/saif-sports/branding/brand-logo.webp?v=2')
    const dir = path.join(tmp, 'saif-sports', 'branding')
    expect((await fs.readdir(dir)).sort()).toEqual([
      'brand-logo-1200.webp',
      'brand-logo-400.webp',
      'brand-logo-800.webp',
      'brand-logo.webp',
    ])
    expect((await fs.readFile(path.join(dir, 'brand-logo.webp'))).equals(second)).toBe(true)
    const meta = await sharp(await fs.readFile(path.join(dir, 'brand-logo-800.webp'))).metadata()
    expect(meta.width).toBe(600)
  })

  it('deletes an original and its variants, ignoring missing files', async () => {
    const bytes = await sharp({
      create: {
        width: 300,
        height: 200,
        channels: 3,
        background: { r: 20, g: 90, b: 160 },
      },
    })
      .webp()
      .toBuffer()
    await writeLocalMedia({
      bytes,
      fileName: 'cover-20260101010101.webp',
      folder: '/saif-sports/test',
      kind: 'image',
      version: '7',
    })
    const removed = await deleteLocalMedia('saif-sports/test/cover-20260101010101.webp')
    expect(removed.sort()).toEqual([
      'saif-sports/test/cover-20260101010101-1200.webp',
      'saif-sports/test/cover-20260101010101-400.webp',
      'saif-sports/test/cover-20260101010101-800.webp',
      'saif-sports/test/cover-20260101010101.webp',
    ])
    expect(await fs.readdir(path.join(tmp, 'saif-sports', 'test'))).toEqual([])
    expect(await deleteLocalMedia('saif-sports/test/cover-20260101010101.webp')).toEqual([])
  })

  it('cleans variants when the original is missing, skips videos, refuses unsafe paths', async () => {
    const dir = path.join(tmp, 'saif-sports', 'about', 'videos')
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, 'clip.mp4'), Buffer.from('mp4'))
    await fs.writeFile(path.join(dir, 'clip-400.webp'), Buffer.from('stray'))
    expect(await deleteLocalMedia('saif-sports/about/videos/clip.mp4')).toEqual([
      'saif-sports/about/videos/clip.mp4',
    ])
    expect(await fs.readdir(dir)).toEqual(['clip-400.webp'])

    const imgDir = path.join(tmp, 'saif-sports', 'test')
    await fs.mkdir(imgDir, { recursive: true })
    await fs.writeFile(path.join(imgDir, 'orphan-800.webp'), Buffer.from('v'))
    expect(await deleteLocalMedia('saif-sports/test/orphan.png')).toEqual([
      'saif-sports/test/orphan-800.webp',
    ])

    await expect(deleteLocalMedia('../escape.png')).resolves.toEqual([])
    await expect(deleteLocalMedia('/.migration-backups/x.json')).resolves.toEqual([])
    await expect(deleteLocalMedia('')).resolves.toEqual([])
    await expect(deleteLocalMedia(null)).resolves.toEqual([])
  })
})
