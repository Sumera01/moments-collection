import { extensionFor, hashDistance, isInformative, makeVersions } from './images'
import { BUCKET, db, SUPABASE_KEY, SUPABASE_URL } from './supabase'
import type { PhotoRow, PhotoStatus } from './types'

const STALE_UPLOAD_MS = 15 * 60 * 1000

/** A row whose upload did not finish: marked failed, or abandoned mid-way. */
export const hasFailed = (p: PhotoRow) =>
  p.status === 'failed' || (p.status === 'uploading' && Date.now() - Date.parse(p.updated_at) > STALE_UPLOAD_MS)

const must = <T>({ data, error }: { data: T; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message)
  return data
}

export async function listPhotos(onlyPublished = false): Promise<PhotoRow[]> {
  const rows: PhotoRow[] = []
  for (let from = 0; ; from += 1000) {
    let query = db().from('photos').select('*').order('sort_order').order('created_at').range(from, from + 999)
    if (onlyPublished) query = query.eq('status', 'published')
    const page = must(await query) as PhotoRow[]
    rows.push(...page)
    if (page.length < 1000) return rows
  }
}

export function findDuplicate(rows: PhotoRow[], contentHash: string | null, perceptualHash: string | null) {
  const exact = contentHash && rows.find((r) => r.content_hash === contentHash && !hasFailed(r))
  if (exact) return { row: exact, exact: true }
  if (!perceptualHash || !isInformative(perceptualHash)) return null
  const near = rows.find((r) => r.perceptual_hash && !hasFailed(r) && hashDistance(r.perceptual_hash, perceptualHash) <= 3)
  return near ? { row: near, exact: false } : null
}

/** XHR rather than the SDK, because only XHR reports upload progress. */
async function putObject(path: string, body: Blob, onBytes: (sent: number) => void) {
  const { data } = await db().auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Your session has expired. Sign in again.')

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`)
    xhr.setRequestHeader('authorization', `Bearer ${token}`)
    xhr.setRequestHeader('apikey', SUPABASE_KEY)
    xhr.setRequestHeader('content-type', body.type)
    xhr.setRequestHeader('cache-control', 'max-age=31536000')
    xhr.setRequestHeader('x-upsert', 'true') // lets a retry resume over its own partial files
    xhr.timeout = 120_000
    xhr.upload.onprogress = (e) => e.lengthComputable && onBytes(e.loaded)
    xhr.onload = () => {
      if (xhr.status < 300) return resolve()
      let message = `Upload failed (${xhr.status})`
      try {
        message = JSON.parse(xhr.responseText).message ?? message
      } catch {
        /* keep the status message */
      }
      reject(new Error(message))
    }
    xhr.onerror = () => reject(new Error('Network error. Check your connection and retry.'))
    xhr.ontimeout = () => reject(new Error('The upload timed out.'))
    xhr.send(body)
  })
}

/** Makes the three versions and their (never reused) paths. */
async function prepare(id: string, file: File) {
  const { thumbnail, display } = await makeVersions(file)
  const stamp = Date.now().toString(36)
  const files = [
    { path: `originals/${id}-${stamp}.${extensionFor(file.type)}`, body: file as Blob },
    { path: `thumbnails/${id}-${stamp}.${extensionFor(thumbnail.type)}`, body: thumbnail },
    { path: `optimized/${id}-${stamp}.${extensionFor(display.type)}`, body: display },
  ]
  const paths = { original_url: files[0].path, thumbnail_url: files[1].path, display_url: files[2].path }
  return { files, paths }
}

async function putAll(files: { path: string; body: Blob }[], onProgress: (fraction: number) => void) {
  const total = files.reduce((n, f) => n + f.body.size, 0)
  let done = 0
  for (const f of files) {
    await putObject(f.path, f.body, (sent) => onProgress(Math.min(0.99, (done + sent) / total)))
    done += f.body.size
  }
}

async function removeFiles(paths: string[]) {
  if (paths.length) must(await db().storage.from(BUCKET).remove(paths))
}

const pathsOf = (p: Pick<PhotoRow, 'original_url' | 'thumbnail_url' | 'display_url'>) => [
  p.original_url,
  p.thumbnail_url,
  p.display_url,
]

export interface NewPhoto {
  id: string
  file: File
  caption: string
  status: 'draft' | 'published'
  contentHash: string | null
  perceptualHash: string | null
}

/**
 * Row first (as "uploading"), then files, then the final status, so an interrupted upload
 * stays visible in the dashboard. Safe to call again with the same id to retry.
 */
export async function uploadPhoto(input: NewPhoto, onProgress: (fraction: number) => void) {
  const { files, paths } = await prepare(input.id, input.file)
  const existing = must(await db().from('photos').select('*').eq('id', input.id)) as PhotoRow[]
  const fields = {
    ...paths,
    caption: input.caption.trim(),
    status: 'uploading' as PhotoStatus,
    content_hash: input.contentHash,
    perceptual_hash: input.perceptualHash,
  }
  if (existing.length) {
    await removeFiles(pathsOf(existing[0]))
    must(await db().from('photos').update(fields).eq('id', input.id))
  } else {
    must(await db().from('photos').insert({ id: input.id, ...fields }))
  }

  try {
    await putAll(files, onProgress)
    must(await db().from('photos').update({ status: input.status }).eq('id', input.id))
    onProgress(1)
  } catch (error) {
    // best effort: if the network is gone, the row goes stale and counts as failed anyway
    await db().from('photos').update({ status: 'failed' }).eq('id', input.id)
    throw error
  }
}

/** New files go up first; the old ones are removed only after the row points elsewhere. */
export async function replacePhoto(row: PhotoRow, file: File, contentHash: string | null, perceptualHash: string | null, onProgress: (f: number) => void) {
  const { files, paths } = await prepare(row.id, file)
  try {
    await putAll(files, onProgress)
    const status = hasFailed(row) || row.status === 'uploading' ? 'draft' : row.status
    must(await db().from('photos').update({ ...paths, status, content_hash: contentHash, perceptual_hash: perceptualHash }).eq('id', row.id))
  } catch (error) {
    await db().storage.from(BUCKET).remove(files.map((f) => f.path))
    throw error
  }
  // a leftover file is harmless (unreadable without admin), so do not fail the replace
  await db().storage.from(BUCKET).remove(pathsOf(row))
}

export async function updateCaption(id: string, caption: string) {
  must(await db().from('photos').update({ caption: caption.trim() }).eq('id', id))
}

export async function setStatus(ids: string[], status: 'draft' | 'published') {
  if (ids.length) must(await db().from('photos').update({ status }).in('id', ids))
}

/**
 * Hide, delete files, then delete the row. If any step fails the row is still there,
 * so deleting again finishes the job and nothing is orphaned.
 */
export async function deletePhotos(rows: PhotoRow[]) {
  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50)
    const ids = batch.map((r) => r.id)
    must(await db().from('photos').update({ status: 'draft' }).in('id', ids))
    await removeFiles(batch.flatMap(pathsOf))
    must(await db().from('photos').delete().in('id', ids))
  }
}

export async function saveOrder(ids: string[]) {
  must(await db().rpc('reorder_photos', { ids }))
}
