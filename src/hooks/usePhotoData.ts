import { useCallback, useEffect, useState } from 'react'
import { getSamplePhotos } from '../data/samplePhotos'
import { listPhotos } from '../lib/photos'
import { signedUrls } from '../lib/signedUrls'
import { isConfigured } from '../lib/supabase'
import type { Photo } from '../lib/types'

export type PhotoData =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; photos: Photo[] }

/** `?n=300` repeats the samples to load-test (only before Supabase is configured). */
function samples() {
  const requested = Number(new URLSearchParams(location.search).get('n'))
  return getSamplePhotos(Number.isInteger(requested) && requested > 0 ? Math.min(requested, 600) : 30)
}

async function published(): Promise<Photo[]> {
  const rows = await listPhotos(true)
  const urls = await signedUrls(rows.flatMap((r) => [r.thumbnail_url, r.display_url]))
  return rows.flatMap((r) => {
    const thumbnailUrl = urls.get(r.thumbnail_url)
    const displayUrl = urls.get(r.display_url)
    return thumbnailUrl && displayUrl ? [{ id: r.id, caption: r.caption, thumbnailUrl, displayUrl }] : []
  })
}

export function usePhotoData(): PhotoData & { retry: () => void } {
  const [data, setData] = useState<PhotoData>(() =>
    isConfigured ? { status: 'loading' } : { status: 'ready', photos: samples() },
  )
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!isConfigured) return
    let alive = true
    setData({ status: 'loading' })
    published().then(
      (photos) => alive && setData({ status: 'ready', photos }),
      (e: Error) => alive && setData({ status: 'error', message: e.message }),
    )
    return () => {
      alive = false
    }
  }, [attempt])

  return { ...data, retry: useCallback(() => setAttempt((n) => n + 1), []) }
}
