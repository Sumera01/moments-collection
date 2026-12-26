import { BUCKET, db } from './supabase'

const LIFETIME = 60 * 60 * 24 // seconds
const KEY = 'moments.signed.v1'
type Cache = Record<string, { url: string; exp: number }>

const read = (): Cache => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}

/**
 * Signed URLs for private objects. Reused until close to expiry, so the browser's image
 * cache keeps working between visits.
 */
export async function signedUrls(paths: string[]): Promise<Map<string, string>> {
  const cache = read()
  const soon = Date.now() + 60 * 60 * 1000
  const missing = paths.filter((p) => !cache[p] || cache[p].exp < soon)

  for (let i = 0; i < missing.length; i += 200) {
    const { data, error } = await db().storage.from(BUCKET).createSignedUrls(missing.slice(i, i + 200), LIFETIME)
    if (error) throw error
    for (const item of data) {
      if (item.path && item.signedUrl) cache[item.path] = { url: item.signedUrl, exp: Date.now() + LIFETIME * 1000 }
    }
  }

  for (const [path, entry] of Object.entries(cache)) if (entry.exp < Date.now()) delete cache[path]
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } catch {
    /* private mode: links are simply re-signed next time */
  }
  return new Map(paths.flatMap((p) => (cache[p] ? [[p, cache[p].url] as const] : [])))
}
