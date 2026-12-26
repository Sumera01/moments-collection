import { useState } from 'react'
import { ACCEPTED, prepareSquare, readSource, type Crop } from '../../lib/images'
import Cropper from './Cropper'
import { replacePhoto, updateCaption } from '../../lib/photos'
import type { PhotoRow } from '../../lib/types'

interface Props {
  row: PhotoRow
  image: string | undefined
  position: number
  total: number
  canMove: boolean
  onMove: (to: number) => Promise<void>
  onDone: () => Promise<void>
  onDelete: () => void
  onStatus: (s: 'draft' | 'published') => Promise<void>
  onClose: () => void
  failed: boolean
}

/** Bottom sheet for one photo. */
export default function PhotoEditor({ row, image, position, total, canMove, onMove, onDone, onDelete, onStatus, onClose, failed }: Props) {
  const [caption, setCaption] = useState(row.caption)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<File | null>(null)

  const act = async (label: string, job: () => Promise<void>) => {
    setBusy(label)
    setError('')
    try {
      await job()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy('')
  }

  const choose = async (file: File) => {
    const check = await readSource(file)
    if (check.error) setError(check.error)
    else setPicked(file)
  }

  const replace = (file: File, crop: Crop) =>
    act('Replacing…', async () => {
      const check = await readSource(file)
      if (check.error) throw new Error(check.error)
      const prepared = await prepareSquare(file, crop)
      await replacePhoto(row, prepared.file, check.contentHash, prepared.perceptualHash, (f) => setBusy(`Replacing… ${Math.round(f * 100)}%`))
      await onDone()
    })

  return (
    <div role="dialog" aria-modal="true" aria-label="Edit photo" className="fixed inset-0 z-10 flex flex-col justify-end bg-black/80">
      <div className="mx-auto flex max-h-[92%] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-3xl border-t border-white/15 bg-[#0a0a0a] px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)]">
        <div className="flex items-center justify-between">
          <p className="m-0 text-xs text-ash">
            {failed ? 'Upload failed' : row.status} · added {new Date(row.created_at).toLocaleDateString()}
          </p>
          <button className="btn" onClick={onClose} disabled={!!busy}>Close</button>
        </div>
        {image && <img src={image} alt={row.caption} className="mx-auto size-40 rounded-xl object-cover" />}

        <textarea value={caption} maxLength={200} rows={2} aria-label="Caption" onChange={(e) => setCaption(e.target.value)} />
        <button
          className="btn btn-primary"
          disabled={!!busy || caption.trim() === row.caption}
          onClick={() => act('Saving…', async () => { await updateCaption(row.id, caption); await onDone() })}
        >
          Save caption
        </button>

        <div className="grid grid-cols-2 gap-2">
          {row.status === 'published' ? (
            <button className="btn" disabled={!!busy} onClick={() => act('Unpublishing…', () => onStatus('draft'))}>Unpublish</button>
          ) : (
            <button className="btn" disabled={!!busy || failed || row.status === 'uploading'} onClick={() => act('Publishing…', () => onStatus('published'))}>Publish</button>
          )}
          <label className={`btn cursor-pointer ${busy ? 'pointer-events-none opacity-35' : ''}`}>
            Replace photo
            <input type="file" accept={ACCEPTED.join(',')} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f) }} />
          </label>
        </div>

        {canMove && (
          <div className="flex items-center gap-2">
            <button className="btn" aria-label="Move to start" disabled={!!busy || position === 0} onClick={() => act('Moving…', () => onMove(0))}>⇤</button>
            <button className="btn" aria-label="Move earlier" disabled={!!busy || position === 0} onClick={() => act('Moving…', () => onMove(position - 1))}>←</button>
            <span className="flex-1 text-center text-sm tabular-nums">{position + 1} of {total}</span>
            <button className="btn" aria-label="Move later" disabled={!!busy || position === total - 1} onClick={() => act('Moving…', () => onMove(position + 1))}>→</button>
            <button className="btn" aria-label="Move to end" disabled={!!busy || position === total - 1} onClick={() => act('Moving…', () => onMove(total - 1))}>⇥</button>
          </div>
        )}

        <p aria-live="polite" className="m-0 min-h-5 text-sm">{error ? <span className="text-[#ff8a7e]">{error}</span> : busy}</p>
        <button className="btn btn-danger" disabled={!!busy} onClick={onDelete}>Delete photo</button>
      </div>
      {picked && <Cropper file={picked} initial={null} onCancel={() => setPicked(null)} onDone={(c) => { const f = picked; setPicked(null); void replace(f, c) }} />}
    </div>
  )
}
