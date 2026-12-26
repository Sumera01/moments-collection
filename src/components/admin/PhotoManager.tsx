import { useCallback, useEffect, useState } from 'react'
import { deletePhotos, hasFailed, listPhotos, saveOrder, setStatus } from '../../lib/photos'
import { signedUrls } from '../../lib/signedUrls'
import type { PhotoRow } from '../../lib/types'
import AdminDashboard, { matches, type Filter } from './AdminDashboard'
import PageShell from './PageShell'
import PhotoEditor from './PhotoEditor'

export default function PhotoManager() {
  const [rows, setRows] = useState<PhotoRow[]>([])
  const [thumbs, setThumbs] = useState(new Map<string, string>())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState(new Set<string>())
  const [editing, setEditing] = useState<string | null>(null)
  const [doomed, setDoomed] = useState<PhotoRow[] | null>(null)

  const reload = useCallback(async () => {
    try {
      const next = await listPhotos()
      setRows(next)
      setError('')
      // failed rows may have no file to sign; that only leaves an empty square
      setThumbs(await signedUrls(next.filter((r) => !hasFailed(r)).map((r) => r.thumbnail_url)))
    } catch (e) {
      setError((e as Error).message)
    }
    setLoading(false)
  }, [])

  useEffect(() => void reload(), [reload])

  const visible = rows.filter((r) => matches(r, filter) && r.caption.toLowerCase().includes(search.trim().toLowerCase()))
  const picked = rows.filter((r) => selected.has(r.id))
  const current = rows.find((r) => r.id === editing)

  const run = async (job: () => Promise<void>) => {
    setBusy(true)
    setError('')
    let failure = ''
    try {
      await job()
    } catch (e) {
      failure = (e as Error).message
    }
    await reload()
    if (failure) setError(failure)
    setBusy(false)
  }

  const move = async (id: string, to: number) => {
    const ids = rows.map((r) => r.id)
    ids.splice(to, 0, ...ids.splice(ids.indexOf(id), 1))
    await saveOrder(ids)
    await reload()
  }

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const stopSelecting = () => {
    setSelecting(false)
    setSelected(new Set())
  }

  return (
    <PageShell
      title="Admin"
      footer={
        selecting && (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-xs text-ash">{picked.length} selected</p>
            <div className="grid grid-cols-3 gap-2">
              <button className="btn" disabled={busy || !picked.length} onClick={() => run(async () => {
                await setStatus(picked.filter((r) => r.status === 'draft').map((r) => r.id), 'published')
                stopSelecting()
              })}>Publish</button>
              <button className="btn" disabled={busy || !picked.length} onClick={() => run(async () => {
                await setStatus(picked.filter((r) => r.status === 'published').map((r) => r.id), 'draft')
                stopSelecting()
              })}>Unpublish</button>
              <button className="btn btn-danger" disabled={busy || !picked.length} onClick={() => setDoomed(picked)}>Delete</button>
            </div>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <AdminDashboard rows={rows} filter={filter} onFilter={setFilter} />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search captions" aria-label="Search captions" />
        <div className="flex justify-between gap-2">
          <button className="btn" onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>{selecting ? 'Done' : 'Select'}</button>
          {selecting && <button className="btn" onClick={() => setSelected(new Set(visible.map((r) => r.id)))}>Select all shown</button>}
          <button className="btn" disabled={busy} onClick={() => run(async () => {})}>Refresh</button>
        </div>
        {error && <p role="alert" className="m-0 text-sm text-[#ff8a7e]">{error}</p>}
        {loading && <p className="text-ash">Loading…</p>}
        {!loading && !visible.length && <p className="text-ash">No photos here.</p>}

        <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
          {visible.map((r) => (
            <li key={r.id} className="min-w-0">
              <button
                type="button"
                data-photo={r.caption}
                aria-pressed={selecting ? selected.has(r.id) : undefined}
                onClick={() => (selecting ? toggle(r.id) : setEditing(r.id))}
                className={`block w-full text-left ${selected.has(r.id) ? 'opacity-100 outline-2 outline-paper' : ''}`}
              >
                {thumbs.get(r.thumbnail_url) ? (
                  <img src={thumbs.get(r.thumbnail_url)} alt="" loading="lazy" className="aspect-square w-full rounded-md object-cover" />
                ) : (
                  <span className="block aspect-square w-full rounded-md bg-white/10" />
                )}
                <span className="mt-1 block truncate text-xs">{selected.has(r.id) && '✓ '}{r.caption || 'No caption'}</span>
                <span className="block text-[11px] text-ash">
                  {hasFailed(r) ? 'failed' : r.status} · {new Date(r.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {current && (
        <PhotoEditor
          key={current.id}
          row={current}
          failed={hasFailed(current)}
          image={thumbs.get(current.thumbnail_url)}
          position={rows.indexOf(current)}
          total={rows.length}
          canMove={filter === 'all' && !search.trim()}
          onMove={(to) => move(current.id, to)}
          onDone={reload}
          onStatus={async (s) => {
            await setStatus([current.id], s)
            await reload()
          }}
          onDelete={() => setDoomed([current])}
          onClose={() => setEditing(null)}
        />
      )}

      {doomed && (
        <div role="alertdialog" aria-modal="true" aria-label="Confirm delete" className="fixed inset-0 z-20 flex items-center justify-center bg-black/85 px-6">
          <div className="flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-white/15 bg-[#0a0a0a] p-5">
            <p className="m-0 font-bold">Delete {doomed.length === 1 ? 'this photo' : `${doomed.length} photos`}?</p>
            <p className="m-0 text-sm text-ash">The original and both resized copies are removed. This cannot be undone.</p>
            <button className="btn btn-danger" disabled={busy} onClick={async () => {
              await run(() => deletePhotos(doomed))
              setDoomed(null)
              setEditing(null)
              stopSelecting()
            }}>{busy ? 'Deleting…' : 'Delete permanently'}</button>
            <button className="btn" disabled={busy} onClick={() => setDoomed(null)}>Keep</button>
          </div>
        </div>
      )}
    </PageShell>
  )
}
