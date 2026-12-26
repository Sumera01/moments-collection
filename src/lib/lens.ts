/**
 * The viewer is an endless wall of cells seen through a lens. These are the lens
 * equations, used by both the shader (drawing) and JS (tap hit-testing), which must agree.
 *
 * Grid space: one unit per cell. Screen space: CSS pixels around the lens centre.
 *   r(rho) = sMin * rho + A * tanh(rho / RHO0)
 * so a cell is ~sMax px wide at the centre and ~sMin px far away.
 */
export const RHO0 = 1.5
export const JITTER = 0.14

export interface Lens { sMin: number; sMax: number }
export interface Cell { i: number; j: number }

export const lensA = (l: Lens) => (l.sMax - l.sMin) * RHO0
export const lensR = (l: Lens, rho: number) => l.sMin * rho + lensA(l) * Math.tanh(rho / RHO0)

export function lensRho(l: Lens, r: number) {
  let rho = r / l.sMax
  for (let n = 0; n < 6; n++) {
    const t = Math.tanh(rho / RHO0)
    rho -= (lensR(l, rho) - r) / (l.sMin + (lensA(l) / RHO0) * (1 - t * t))
  }
  return rho
}

const fract = (v: number) => v - Math.floor(v)
const mod = (a: number, b: number) => ((a % b) + b) % b

/** Centre of a cell in grid space: a lattice with a little irregularity. */
export function seed(c: Cell) {
  const mx = mod(c.i, 64)
  const my = mod(c.j, 64)
  return {
    x: c.i + (fract(Math.sin(mx * 12.9898 + my * 78.233) * 43758.5453) - 0.5) * JITTER,
    y: c.j + (fract(Math.sin(mx * 39.3468 + my * 11.135) * 24634.6345) - 0.5) * JITTER,
  }
}

/** Which photo lives in which cell. The pattern repeats every cols x rows. */
export interface Field { cols: number; rows: number; slots: number[] }

export function makeField(count: number): Field {
  const cols = Math.max(6, Math.ceil(Math.sqrt(count)))
  const rows = Math.max(5, Math.ceil(count / cols))
  const slots = Array.from({ length: cols * rows }, (_, k) => k % count)
  for (let k = slots.length - 1; k > 0; k--) {
    const n = Math.floor(Math.random() * (k + 1))
    ;[slots[k], slots[n]] = [slots[n], slots[k]]
  }
  return { cols, rows, slots }
}

export function photoAt(f: Field, c: Cell) {
  // shift every other repetition so copies do not line up in columns
  const i = c.i + 3 * Math.floor(c.j / f.rows)
  return f.slots[mod(c.j, f.rows) * f.cols + mod(i, f.cols)]
}

/** Nearest cell (by grid distance) holding a given photo. */
export function findCell(f: Field, photo: number, from: { x: number; y: number }): Cell {
  const ci = Math.round(from.x)
  const cj = Math.round(from.y)
  let best: Cell = { i: ci, j: cj }
  let bestD = Infinity
  for (let j = cj - f.rows; j <= cj + f.rows; j++)
    for (let i = ci - f.cols; i <= ci + f.cols; i++) {
      const d = (i - from.x) ** 2 + (j - from.y) ** 2
      if (d < bestD && photoAt(f, { i, j }) === photo) {
        best = { i, j }
        bestD = d
      }
    }
  return best
}

/** The cell drawn under a point (screen space, relative to the lens centre). */
export function cellAtScreen(l: Lens, cam: { x: number; y: number }, qx: number, qy: number): Cell {
  const r = Math.hypot(qx, qy)
  const k = r > 0 ? lensRho(l, r) / r : 0
  const bi = Math.floor(cam.x + qx * k)
  const bj = Math.floor(cam.y + qy * k)
  let best: Cell = { i: bi, j: bj }
  let bestD = Infinity
  for (let j = bj - 1; j <= bj + 2; j++)
    for (let i = bi - 1; i <= bi + 2; i++) {
      const s = seed({ i, j })
      const dx = s.x - cam.x
      const dy = s.y - cam.y
      const rho = Math.hypot(dx, dy)
      const m = rho > 0 ? lensR(l, rho) / rho : 0
      const d = (dx * m - qx) ** 2 + (dy * m - qy) ** 2
      if (d < bestD) {
        best = { i, j }
        bestD = d
      }
    }
  return best
}

export function nearestCell(x: number, y: number): Cell {
  const ci = Math.round(x)
  const cj = Math.round(y)
  let best: Cell = { i: ci, j: cj }
  let bestD = Infinity
  for (let j = cj - 1; j <= cj + 1; j++)
    for (let i = ci - 1; i <= ci + 1; i++) {
      const s = seed({ i, j })
      const d = (s.x - x) ** 2 + (s.y - y) ** 2
      if (d < bestD) {
        best = { i, j }
        bestD = d
      }
    }
  return best
}
