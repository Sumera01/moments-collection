import { useEffect, useRef } from 'react'
import { lensCentre, lensOf, focusFrame, ZOOM, type Rig } from '../lib/rig'
import { cellAtScreen, type Cell } from '../lib/lens'

interface Actions {
  select: (cell: Cell) => void
  close: () => void
  step: (dir: 1 | -1) => void
}

const TAP_SLOP = 10
const TAP_MS = 400
const FLING_WINDOW_MS = 90

function pick(rig: Rig, px: number, py: number): Cell {
  const c = lensCentre(rig.size.w, rig.size.h)
  return cellAtScreen(lensOf(rig), rig.view, px - c.x, py - c.y)
}

/** Grid units moved per CSS pixel of finger travel. */
const perPixel = (rig: Rig) => 1 / (lensOf(rig).sMax * 0.85)

/** Touch-first gestures: drag, momentum, pinch, tap. */
export function useCameraControls(rig: Rig, actions: Actions) {
  const ref = useRef<HTMLDivElement>(null)
  const actionsRef = useRef(actions)
  actionsRef.current = actions

  useEffect(() => {
    const el = ref.current!
    const pointers = new Map<number, { x: number; y: number }>()
    let start = { x: 0, y: 0, t: 0 }
    let tapCandidate = false
    let samples: { x: number; y: number; t: number }[] = []
    let pinch: { dist: number; mx: number; my: number; startDist: number } | null = null

    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const two = () => {
      const [a, b] = [...pointers.values()]
      return { dist: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }
    }

    const pan = (dx: number, dy: number) => {
      const k = perPixel(rig)
      rig.view.x -= dx * k
      rig.view.y -= dy * k
    }

    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId)
      const p = local(e)
      pointers.set(e.pointerId, p)
      if (pointers.size === 1) {
        // a touch that catches a moving field stops it; it is not a selection
        tapCandidate = Math.hypot(rig.view.vx, rig.view.vy) < 2
        start = { ...p, t: e.timeStamp }
        samples = [{ ...p, t: e.timeStamp }]
        rig.dragging = true
        if (rig.focus === null) {
          rig.view.vx = rig.view.vy = 0
          rig.glide = null
        }
      } else {
        tapCandidate = false
        if (pointers.size === 2) {
          const t = two()
          pinch = { ...t, startDist: t.dist }
        }
      }
    }

    const move = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const p = local(e)
      pointers.set(e.pointerId, p)

      if (pointers.size >= 2 && pinch) {
        const next = two()
        if (rig.focus !== null) {
          if (next.dist < pinch.startDist * 0.75) actionsRef.current.close()
        } else {
          pan(next.mx - pinch.mx, next.my - pinch.my)
          rig.view.zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, rig.view.zoom * (next.dist / pinch.dist)))
        }
        pinch = { ...next, startDist: pinch.startDist }
        return
      }

      if (Math.hypot(p.x - start.x, p.y - start.y) > TAP_SLOP) tapCandidate = false
      if (rig.focus === null) pan(p.x - prev.x, p.y - prev.y)
      samples.push({ ...p, t: e.timeStamp })
      while (samples.length > 2 && e.timeStamp - samples[0].t > FLING_WINDOW_MS) samples.shift()
    }

    const up = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      const p = local(e)
      pointers.delete(e.pointerId)

      if (pointers.size === 1) {
        // one finger left after a pinch: carry on dragging without a jump
        pinch = null
        const [rest] = [...pointers.values()]
        samples = [{ ...rest, t: e.timeStamp }]
        start = { ...rest, t: e.timeStamp }
        return
      }
      if (pointers.size > 1) return
      rig.dragging = false
      pinch = null
      if (e.type === 'pointercancel') return

      if (tapCandidate && e.timeStamp - start.t < TAP_MS) {
        if (rig.focus === null) {
          actionsRef.current.select(pick(rig, p.x, p.y))
        } else {
          const { side, centreY } = focusFrame(rig.size.w, rig.size.h)
          const inside = Math.abs(p.x - rig.size.w / 2) <= side / 2 && Math.abs(p.y - centreY) <= side / 2
          if (!inside) actionsRef.current.close()
        }
        return
      }

      if (rig.focus !== null) {
        const dx = p.x - start.x
        const dy = p.y - start.y
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) actionsRef.current.step(dx < 0 ? 1 : -1)
        else if (dy > 90 && dy > Math.abs(dx) * 1.3) actionsRef.current.close()
        return
      }

      // momentum from the last few samples only, so a pause before lifting means no throw
      const first = samples[0]
      const last = samples[samples.length - 1]
      const dt = (last.t - first.t) / 1000
      if (dt > 0.008 && e.timeStamp - last.t < 80) {
        const k = perPixel(rig)
        const clamp = (v: number) => Math.max(-30, Math.min(30, v))
        rig.view.vx = clamp((-(last.x - first.x) * k) / dt)
        rig.view.vy = clamp((-(last.y - first.y) * k) / dt)
      }
    }

    // iOS Safari still emits these even with touch-action: none
    const block = (e: Event) => e.preventDefault()
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('contextmenu', block)
    document.addEventListener('gesturestart', block)
    document.addEventListener('touchmove', block, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('contextmenu', block)
      document.removeEventListener('gesturestart', block)
      document.removeEventListener('touchmove', block)
      rig.dragging = false
    }
  }, [rig])

  return ref
}
