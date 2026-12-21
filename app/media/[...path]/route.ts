import fs from 'node:fs'
import fsp from 'node:fs/promises'
import { Readable } from 'node:stream'
import { contentTypeFor, parseRangeHeader, resolveMediaFile } from '@/lib/local-media.js'

/*
 * GET/HEAD /media/<path> — serves owner uploads from the VPS uploads volume
 * (`/app/uploads`, Phase 2 local media). Read-only:
 * - path segments are validated (no traversal, no dotfiles, no symlinks)
 * - Range requests (video seeking) return 206 + Content-Range; bad ranges 416
 * - uploads/migration stamp URLs with `?v=`, so responses cache immutably
 */

export const runtime = 'nodejs'

const CACHE_CONTROL = 'public, max-age=31536000, immutable'

type MediaContext = { params: Promise<{ path: string[] }> }

async function serve(
  request: Request,
  context: MediaContext,
  headOnly: boolean,
): Promise<Response> {
  const { path } = await context.params
  const file = resolveMediaFile(path)
  if (!file) return new Response('Not found', { status: 404 })

  let stat: fs.Stats
  try {
    stat = await fsp.lstat(file.abs)
  } catch {
    return new Response('Not found', { status: 404 })
  }
  if (!stat.isFile()) return new Response('Not found', { status: 404 })

  const size = stat.size
  const headers = new Headers({
    'Content-Type': contentTypeFor(file.abs),
    'Accept-Ranges': 'bytes',
    'Cache-Control': CACHE_CONTROL,
  })

  if (size === 0) {
    headers.set('Content-Length', '0')
    return new Response(null, { status: 200, headers })
  }

  const range = parseRangeHeader(request.headers.get('range') ?? '', size)
  if (range === 'invalid') {
    headers.set('Content-Range', `bytes */${size}`)
    return new Response(null, { status: 416, headers })
  }

  let status = 200
  let start = 0
  let end = size - 1
  if (range) {
    status = 206
    start = range.start
    end = range.end
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
  }
  headers.set('Content-Length', String(end - start + 1))

  if (headOnly) return new Response(null, { status, headers })

  const nodeStream = fs.createReadStream(file.abs, { start, end })
  return new Response(Readable.toWeb(nodeStream) as unknown as ReadableStream, {
    status,
    headers,
  })
}

export async function GET(request: Request, context: MediaContext) {
  return serve(request, context, false)
}

export async function HEAD(request: Request, context: MediaContext) {
  return serve(request, context, true)
}
