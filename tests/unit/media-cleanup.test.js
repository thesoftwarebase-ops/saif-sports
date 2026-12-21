import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { cleanupReplacedMedia } from '@/lib/media-cleanup.js'

const state = vi.hoisted(() => ({ docs: {}, fail: false }))

vi.mock('@/lib/db.js', () => ({
  getDb: async () => {
    if (state.fail) throw new Error('db unavailable')
    return {
      collection: (name) => ({
        find: () => ({
          toArray: async () => state.docs[name] ?? [],
        }),
      }),
    }
  },
}))

describe('cleanupReplacedMedia', () => {
  let tmp
  let prevUploads
  let prevProvider
  let warn

  beforeEach(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'saif-cleanup-'))
    prevUploads = process.env.UPLOADS_DIR
    prevProvider = process.env.DATA_PROVIDER
    process.env.UPLOADS_DIR = tmp
    process.env.DATA_PROVIDER = 'atlas'
    state.docs = { siteContent: [], sports: [], settings: [] }
    state.fail = false
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(async () => {
    warn.mockRestore()
    if (prevUploads === undefined) delete process.env.UPLOADS_DIR
    else process.env.UPLOADS_DIR = prevUploads
    if (prevProvider === undefined) delete process.env.DATA_PROVIDER
    else process.env.DATA_PROVIDER = prevProvider
    await fs.rm(tmp, { recursive: true, force: true })
  })

  async function put(rel, content = 'x') {
    const abs = path.join(tmp, ...rel.split('/'))
    await fs.mkdir(path.dirname(abs), { recursive: true })
    await fs.writeFile(abs, content)
    return abs
  }

  it('deletes old local media no longer referenced, keeping still-referenced files', async () => {
    const drop = await put('saif-sports/home/hero/old.webp')
    const dropVariant = await put('saif-sports/home/hero/old-400.webp')
    const keep = await put('saif-sports/home/hero/keep.webp')
    const keepVariant = await put('saif-sports/home/hero/keep-400.webp')
    state.docs = {
      siteContent: [
        { slug: 'home-hero', hero: { image: '/media/saif-sports/home/hero/keep.webp?v=2' } },
      ],
      sports: [],
      settings: [{ _id: 'site', logoUrl: '/media/saif-sports/branding/brand-logo.webp?v=1' }],
    }

    const removed = await cleanupReplacedMedia({
      image: '/media/saif-sports/home/hero/old.webp?v=1',
      other: '/media/saif-sports/home/hero/keep.webp?v=1',
    })

    expect(removed.sort()).toEqual([
      'saif-sports/home/hero/old-400.webp',
      'saif-sports/home/hero/old.webp',
    ])
    await expect(fs.access(drop)).rejects.toThrow()
    await expect(fs.access(dropVariant)).rejects.toThrow()
    await expect(fs.access(keep)).resolves.toBeUndefined()
    await expect(fs.access(keepVariant)).resolves.toBeUndefined()
  })

  it('keeps files referenced from any content collection', async () => {
    const shared = await put('saif-sports/sports/cover.png')
    state.docs = {
      siteContent: [],
      sports: [],
      settings: [{ _id: 'site', logoUrl: '/media/saif-sports/sports/cover.png?v=1' }],
    }
    const removed = await cleanupReplacedMedia({ image: '/media/saif-sports/sports/cover.png?v=0' })
    expect(removed).toEqual([])
    await expect(fs.access(shared)).resolves.toBeUndefined()
  })

  it('keeps shared variants when a fixed-name logo changes extension', async () => {
    const oldLogo = await put('saif-sports/branding/brand-logo.png')
    const newLogo = await put('saif-sports/branding/brand-logo.jpg')
    const variants = []
    for (const width of [400, 800, 1200]) {
      variants.push(await put(`saif-sports/branding/brand-logo-${width}.webp`, `variant-${width}`))
    }
    state.docs = {
      siteContent: [],
      sports: [],
      settings: [{ _id: 'site', logoUrl: '/media/saif-sports/branding/brand-logo.jpg?v=2' }],
    }

    const removed = await cleanupReplacedMedia({
      logoUrl: '/media/saif-sports/branding/brand-logo.png?v=1',
    })

    expect(removed).toEqual(['saif-sports/branding/brand-logo.png'])
    await expect(fs.access(oldLogo)).rejects.toThrow()
    await expect(fs.access(newLogo)).resolves.toBeUndefined()
    for (const variant of variants) {
      await expect(fs.access(variant)).resolves.toBeUndefined()
    }
  })

  it('does nothing in mock mode or when the database is unavailable', async () => {
    const file = await put('saif-sports/test/abandoned.png')
    process.env.DATA_PROVIDER = 'mock'
    await expect(
      cleanupReplacedMedia({ image: '/media/saif-sports/test/abandoned.png?v=1' }),
    ).resolves.toEqual([])
    await expect(fs.access(file)).resolves.toBeUndefined()

    process.env.DATA_PROVIDER = 'atlas'
    state.fail = true
    await expect(
      cleanupReplacedMedia({ image: '/media/saif-sports/test/abandoned.png?v=1' }),
    ).resolves.toEqual([])
    await expect(fs.access(file)).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()
  })
})
