import { makeField, seed, type Cell, type Field, type Lens } from './lens'

/**
 * Mutable per-frame state shared by gestures and the render loop.
 * Deliberately outside React so that dragging never causes a re-render.
 */
export interface Rig {
  field: Field
  view: { x: number; y: number; vx: number; vy: number; zoom: number }
  glide: { x: number; y: number } | null
  dragging: boolean
  focus: number | null
  /** cell the focused photo was lifted from */
  focusCell: Cell
  shuffleAt: number
  size: { w: number; h: number }
}

export function createRig(count: number): Rig {
  const s = seed({ i: 0, j: 0 })
  return {
    field: makeField(count),
    view: { x: s.x, y: s.y, vx: 0, vy: 0, zoom: 1 },
    glide: null, dragging: false, focus: null, focusCell: { i: 0, j: 0 }, shuffleAt: 0,
    size: { w: 1, h: 1 },
  }
}

export const ZOOM = { min: 0.7, max: 2 }

export function lensOf(rig: Rig): Lens {
  const base = Math.min(rig.size.w, rig.size.h * 0.62)
  return { sMax: base * 0.4 * rig.view.zoom, sMin: base * 0.03 * rig.view.zoom }
}

export const lensCentre = (w: number, h: number) => ({ x: w / 2, y: h * 0.55 })

/** Where the lifted photo sits. */
export function focusFrame(w: number, h: number) {
  return { side: Math.min(w * 0.9, h * 0.56), centreY: h * 0.56 }
}

export function glideTo(rig: Rig, cell: Cell) {
  rig.view.vx = rig.view.vy = 0
  rig.glide = seed(cell)
}

export function recentre(rig: Rig) {
  glideTo(rig, { i: 0, j: 0 })
  rig.view.zoom = 1
}
