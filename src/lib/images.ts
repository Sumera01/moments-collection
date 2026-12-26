export const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_BYTES = 10 * 1024 * 1024 // keep in step with the bucket limit in the SQL
export const MIN_SIDE = 1080
const THUMB_SIDE = 256
const DISPLAY_MAX = 1600

export interface Inspection {
  error: string | null
  contentHash: string | null
  perceptualHash: string | null
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')

function draw(source: ImageBitmap, w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: w < 32 })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, w, h)
  return { canvas, ctx }
}

/** 64-bit difference hash: catches the same picture re-saved or resized. */
function differenceHash(bitmap: ImageBitmap) {
  const { ctx } = draw(bitmap, 9, 8)
  const px = ctx.getImageData(0, 0, 9, 8).data
  const grey = (x: number, y: number) => {
    const i = (y * 9 + x) * 4
    return px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114
  }
  let bits = ''
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += grey(x, y) > grey(x + 1, y) ? '1' : '0'
  return BigInt(`0b${bits}`).toString(16).padStart(16, '0')
}

export function hashDistance(a: string, b: string) {
  let v = BigInt(`0x${a}`) ^ BigInt(`0x${b}`)
  let n = 0
  while (v) {
    n += Number(v & 1n)
    v >>= 1n
  }
  return n
}

/** Flat or near-flat images all hash alike, so their perceptual hash says nothing. */
export const isInformative = (hash: string) => {
  const ones = hashDistance(hash, '0')
  return ones > 6 && ones < 58
}

export async function inspect(file: File): Promise<Inspection> {
  const fail = (error: string): Inspection => ({ error, contentHash: null, perceptualHash: null })
  if (!ACCEPTED.includes(file.type)) return fail('Use a JPEG, PNG or WebP photo.')
  if (file.size > MAX_BYTES) return fail(`Too large (${(file.size / 1048576).toFixed(1)} MB). The limit is 10 MB.`)

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return fail('This file could not be read as an image.')
  }
  try {
    const { width, height } = bitmap
    if (width !== height) return fail(`Not square (${width} × ${height}). Crop it to a square first.`)
    if (width < MIN_SIDE) return fail(`Too small (${width} px). Photos need to be at least ${MIN_SIDE} × ${MIN_SIDE}.`)
    // crypto.subtle exists only on https and localhost
    const contentHash = crypto.subtle ? hex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())) : null
    return { error: null, contentHash, perceptualHash: differenceHash(bitmap) }
  } finally {
    bitmap.close()
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not resize this photo.'))), type, quality),
  )

/** WebP where the browser can encode it; Safari silently returns PNG, so fall back to JPEG. */
async function encode(canvas: HTMLCanvasElement, quality: number) {
  const webp = await toBlob(canvas, 'image/webp', quality)
  return webp.type === 'image/webp' ? webp : toBlob(canvas, 'image/jpeg', quality)
}

/** The two derived sizes. The original file itself is uploaded untouched. */
export async function makeVersions(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const side = Math.min(bitmap.width, DISPLAY_MAX)
    const thumbnail = await encode(draw(bitmap, THUMB_SIDE, THUMB_SIDE).canvas, 0.8)
    const display = await encode(draw(bitmap, side, side).canvas, 0.88)
    return { thumbnail, display }
  } finally {
    bitmap.close()
  }
}

export const extensionFor = (type: string) => (type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg')
