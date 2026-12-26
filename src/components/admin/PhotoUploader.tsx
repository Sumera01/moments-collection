import { useEffect, useRef, useState } from 'react'
import { ACCEPTED, prepareSquare, readSource, type Crop } from '../../lib/images'
import { findDuplicate, listPhotos, uploadPhoto } from '../../lib/photos'
import type { PhotoRow } from '../../lib/types'
import Cropper from './Cropper'
import PageShell from './PageShell'

type State = 'checking' | 'invalid' | 'ready' | 'queued' | 'uploading' | 'done' | 'error'

interface Item {
  id: string
  /** what the camera roll gave us */
  source: File
  /** the square that gets uploaded */
  file: File
  crop: Crop | null
  note: string
  preview: string
  caption: string
  state: State
  progress: number
  message: string
  duplicate: string
  target: 'draft' | 'published'
  contentHash: string | null
  perceptualHash: string | null
}

const PARALLEL = 3

// randomUUID needs https; this also works when testing over a LAN address
const uuid = () =>
  crypto.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
  )

export default function PhotoUploader() {
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)
  const [cropping, setCropping] = useState<string | null>(null)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const checks = useRef(Promise.resolve())
  const seen = useRef<{ contentHash: string; id: string }[]>([])

  const patch = (id: string, change: Partial<Item>) =>
    setItems((list) => list.map((it) => (it.id === id ? { ...it, ...change } : it)))

  useEffect(() => () => itemsRef.current.forEach((it) => URL.revokeObjectURL(it.preview)), [])

  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [busy])

  const add = (files: File[]) => {
    const fresh: Item[] = files.map((file) => ({
      id: uuid(), source: file, file, crop: null, note: '', preview: URL.createObjectURL(file), caption: '', state: 'checking',
      progress: 0, message: '', duplicate: '', target: 'draft', contentHash: null, perceptualHash: null,
    }))
    setItems((list) => [...list, ...fresh])

    // one at a time: decoding many large images at once can crash a phone tab
    checks.current = checks.current.then(async () => {
      let existing: PhotoRow[] = []
      try {
        existing = await listPhotos()
      } catch {
        /* duplicate check is advisory; upload still validates everything else */
      }
      for (const item of fresh) {
        const result = await readSource(item.source)
        if (result.error) {
          patch(item.id, { state: 'invalid', message: result.error })
          continue
        }
        let prepared
        try {
          prepared = await prepareSquare(item.source, null)
        } catch (e) {
          patch(item.id, { state: 'invalid', message: (e as Error).message })
          continue
        }
        URL.revokeObjectURL(item.preview)
        const found = findDuplicate(existing, result.contentHash, prepared.perceptualHash)
        const twin = result.contentHash && seen.current.some((s) => s.contentHash === result.contentHash)
        const duplicate = twin
          ? 'Same file is selected twice.'
          : found
            ? `${found.exact ? 'Already uploaded' : 'Looks like'}: “${found.row.caption || 'untitled'}”`
            : ''
        if (result.contentHash) seen.current.push({ contentHash: result.contentHash, id: item.id })
        patch(item.id, { state: 'ready', duplicate, contentHash: result.contentHash, perceptualHash: prepared.perceptualHash, file: prepared.file, note: prepared.note, preview: URL.createObjectURL(prepared.file) })
      }
    })
  }

  const remove = (item: Item) => {
    URL.revokeObjectURL(item.preview)
    seen.current = seen.current.filter((s) => s.id !== item.id)
    setItems((list) => list.filter((it) => it.id !== item.id))
  }

  const run = async (ids: string[], target?: 'draft' | 'published') => {
    setBusy(true)
    const queue = itemsRef.current.filter((it) => ids.includes(it.id)).map((it) => ({ ...it, target: target ?? it.target }))
    queue.forEach((it) => patch(it.id, { state: 'queued', target: it.target, message: '', progress: 0 }))
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { id, file, target, contentHash, perceptualHash } = next
        patch(id, { state: 'uploading' })
        const caption = itemsRef.current.find((it) => it.id === id)?.caption ?? ''
        try {
          await uploadPhoto({ id, file, caption, status: target, contentHash, perceptualHash }, (progress) => patch(id, { progress }))
          patch(id, { state: 'done', progress: 1 })
        } catch (e) {
          patch(id, { state: 'error', message: (e as Error).message })
        }
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker))
    setBusy(false)
  }

  const applyCrop = async (item: Item, crop: Crop) => {
    setCropping(null)
    patch(item.id, { state: 'checking', message: '' })
    try {
      const prepared = await prepareSquare(item.source, crop)
      URL.revokeObjectURL(item.preview)
      patch(item.id, { state: 'ready', crop, file: prepared.file, note: prepared.note, perceptualHash: prepared.perceptualHash, preview: URL.createObjectURL(prepared.file) })
    } catch (e) {
      patch(item.id, { state: 'error', message: (e as Error).message })
    }
  }
  const cropItem = items.find((it) => it.id === cropping)

  const ready = items.filter((it) => it.state === 'ready').map((it) => it.id)
  const failed = items.filter((it) => it.state === 'error').map((it) => it.id)
  const done = items.filter((it) => it.state === 'done').length
  const checking = items.some((it) => it.state === 'checking')

  return (
    <PageShell
      title="Upload"
      footer={
        items.length > 0 && (
          <div className="flex flex-col gap-2">
            <p aria-live="polite" className="m-0 text-xs text-ash">
              {done} uploaded · {ready.length} ready{failed.length > 0 && ` · ${failed.length} failed`}
              {busy && ' · keep this page open'}
            </p>
            {failed.length > 0 && (
              <button className="btn" disabled={busy} onClick={() => run(failed)}>Retry failed</button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button className="btn" disabled={busy || checking || !ready.length} onClick={() => run(ready, 'draft')}>Save as draft</button>
              <button className="btn btn-primary" disabled={busy || checking || !ready.length} onClick={() => run(ready, 'published')}>Publish</button>
            </div>
          </div>
        )
      }
    >
      <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-white/30 p-4 text-center">
        <span className="font-bold">Choose photos</span>
        <span className="text-sm text-ash">JPEG, PNG or WebP. Any shape: each photo is cropped to a square, and you can adjust it.</span>
        <input
          type="file"
          accept={ACCEPTED.join(',')}
          multiple
          className="sr-only"
          onChange={(e) => {
            add(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </label>

      <ul className="m-0 mt-4 flex list-none flex-col gap-4 p-0">
        {items.map((it) => (
          <li key={it.id} data-state={it.state} className="flex gap-3">
            <img src={it.preview} alt="" loading="lazy" className="size-20 shrink-0 rounded-lg bg-white/5 object-cover" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <input
                value={it.caption}
                maxLength={200}
                placeholder="Caption"
                aria-label={`Caption for ${it.file.name}`}
                disabled={it.state === 'invalid' || it.state === 'done' || it.state === 'uploading'}
                onChange={(e) => patch(it.id, { caption: e.target.value })}
              />
              {it.state === 'uploading' && (
                <progress className="h-1 w-full accent-[#ece8e1]" max={1} value={it.progress} aria-label="Upload progress" />
              )}
              <p className="m-0 text-xs break-words text-ash">
                {it.state === 'checking' && 'Checking…'}
                {it.state === 'queued' && 'Waiting…'}
                {it.state === 'uploading' && `${Math.round(it.progress * 100)}%`}
                {it.state === 'done' && (it.target === 'published' ? 'Published' : 'Saved as draft')}
                {(it.state === 'invalid' || it.state === 'error') && <span className="text-[#ff8a7e]">{it.message}</span>}
                {it.state === 'ready' && it.note && <span className="block text-[#e8c56b]">{it.note}</span>}
                {it.state === 'ready' && it.duplicate && <span className="text-[#e8c56b]">Possible duplicate. {it.duplicate}</span>}
              </p>
              <div className="flex gap-2">
                {(it.state === 'ready' || it.state === 'error') && !busy && (
                  <button className="btn" onClick={() => setCropping(it.id)}>Adjust crop</button>
                )}
                {it.state === 'error' && <button className="btn" disabled={busy} onClick={() => run([it.id])}>Retry</button>}
                {(it.state === 'ready' || it.state === 'invalid' || it.state === 'error') && !busy && (
                  <button className="btn" onClick={() => remove(it)}>Remove</button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {cropItem && <Cropper file={cropItem.source} initial={cropItem.crop} onCancel={() => setCropping(null)} onDone={(c) => applyCrop(cropItem, c)} />}
    </PageShell>
  )
}
