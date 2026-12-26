import { useCallback, useEffect, useRef, useState } from 'react'
import { centreCrop, type Crop } from '../../lib/images'

const MAX_ZOOM = 6

/** Full-screen square crop: drag to move, pinch or slide to zoom. */
export default function Cropper({ file, initial, onCancel, onDone }: { file: File; initial: Crop | null; onCancel: () => void; onDone: (crop: Crop) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const bitmap = useRef<ImageBitmap | null>(null)
  const view = useRef({ zoom: 1, cx: 0, cy: 0 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [zoom, setZoom] = useState(1)
  const frame = Math.min(window.innerWidth - 32, 360)

  const geometry = () => {
    const b = bitmap.current!
    const size = Math.min(b.width, b.height) / view.current.zoom
    return { b, size }
  }

  const paint = useCallback(() => {
    const el = canvas.current
    if (!el || !bitmap.current) return
    const { b, size } = geometry()
    const v = view.current
    v.cx = Math.min(b.width - size / 2, Math.max(size / 2, v.cx))
    v.cy = Math.min(b.height - size / 2, Math.max(size / 2, v.cy))
    const ctx = el.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, el.width, el.height)
    ctx.drawImage(b, v.cx - size / 2, v.cy - size / 2, size, size, 0, 0, el.width, el.height)
  }, [])

  useEffect(() => {
    let alive = true
    createImageBitmap(file).then(
      (b) => {
        if (!alive) return b.close()
        bitmap.current = b
        const start = initial ?? centreCrop(b.width, b.height)
        view.current = { zoom: Math.min(b.width, b.height) / start.size, cx: start.x + start.size / 2, cy: start.y + start.size / 2 }
        setZoom(view.current.zoom)
        setReady(true)
      },
      () => alive && setError('This photo could not be opened.'),
    )
    return () => {
      alive = false
      bitmap.current?.close()
    }
  }, [file, initial])

  useEffect(() => {
    if (ready) paint()
  }, [ready, paint, zoom])

  const spread = () => {
    const [a, b] = [...pointers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  const setZoomTo = (next: number) => {
    view.current.zoom = Math.min(MAX_ZOOM, Math.max(1, next))
    setZoom(view.current.zoom)
    paint()
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Crop photo" className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black px-4">
      <p className="m-0 text-center text-sm text-ash">Drag to move. Pinch or use the slider to zoom.</p>
      {error ? (
        <p role="alert" className="text-[#ff8a7e]">{error}</p>
      ) : (
        <div className="relative" style={{ width: frame, height: frame }}>
          <canvas
            ref={canvas}
            data-cropper
            width={Math.round(frame * Math.min(devicePixelRatio, 2))}
            height={Math.round(frame * Math.min(devicePixelRatio, 2))}
            style={{ width: frame, height: frame, touchAction: 'none' }}
            className="block rounded-sm bg-[#111]"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
            }}
            onPointerMove={(e) => {
              const last = pointers.current.get(e.pointerId)
              if (!last || !bitmap.current) return
              if (pointers.current.size >= 2) {
                const before = spread()
                pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
                setZoomTo(view.current.zoom * (spread() / Math.max(before, 1)))
              } else {
                const { size } = geometry()
                const k = size / frame
                view.current.cx -= (e.clientX - last.x) * k
                view.current.cy -= (e.clientY - last.y) * k
                pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
                paint()
              }
            }}
            onPointerUp={(e) => pointers.current.delete(e.pointerId)}
            onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 border border-white/70"
            style={{
              backgroundImage:
                'linear-gradient(to right, transparent 33%, rgb(255 255 255 / .35) 33% calc(33% + 1px), transparent calc(33% + 1px) 66%, rgb(255 255 255 / .35) 66% calc(66% + 1px), transparent calc(66% + 1px)),' +
                'linear-gradient(to bottom, transparent 33%, rgb(255 255 255 / .35) 33% calc(33% + 1px), transparent calc(33% + 1px) 66%, rgb(255 255 255 / .35) 66% calc(66% + 1px), transparent calc(66% + 1px))',
            }}
          />
        </div>
      )}
      <input
        type="range"
        aria-label="Zoom"
        min={1}
        max={MAX_ZOOM}
        step={0.01}
        value={zoom}
        disabled={!ready}
        onChange={(e) => setZoomTo(Number(e.target.value))}
        style={{ width: frame, padding: 0, border: 0, background: 'transparent' }}
      />
      <div className="flex gap-3">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button
          type="button"
          className="btn"
          disabled={!ready}
          onClick={() => {
            const b = bitmap.current!
            view.current.cx = b.width / 2
            view.current.cy = b.height / 2
            setZoomTo(1)
          }}
        >
          Reset
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!ready}
          onClick={() => {
            const { size } = geometry()
            onDone({ x: view.current.cx - size / 2, y: view.current.cy - size / 2, size })
          }}
        >
          Use crop
        </button>
      </div>
    </div>
  )
}
