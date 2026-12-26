export const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_BYTES = 10 * 1024 * 1024 // keep in step with the bucket limit in the SQL
const THUMB_SIDE = 256
const DISPLAY_MAX = 1600

export interface Crop { x: number; y: number; size: number } // in source pixels

const OUTPUT_MIN = 1080
const OUTPUT_MAX = 2160
export const MAX_INPUT_BYTES = 40 * 1024 * 1024
const MIN_SOURCE = 300

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')

function draw(source: ImageBitmap, w: number, h: number, crop?: Crop) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: w < 32 })!
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  if (crop) ctx.drawImage(source, crop.x, crop.y, crop.size, crop.size, 0, 0, w, h)
  else ctx.drawImage(source, 0, 0, w, h)
  return { canvas, ctx }
}

/** 64-bit difference hash: catches the same picture re-saved or resized. */
function differenceHash(bitmap: ImageBitmap, crop: Crop) {
  const { ctx } = draw(bitmap, 9, 8, crop)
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

export const centreCrop = (width: number, height: number): Crop => {
  const size = Math.min(width, height)
  return { x: (width - size) / 2, y: (height - size) / 2, size }
}

export interface Source {
  error: string | null
  width: number
  height: number
  contentHash: string | null
}

/** Checks that a picked file is a readable photo. Shape and size are fixed later by cropping. */
export async function readSource(file: File): Promise<Source> {
  const fail = (error: string): Source => ({ error, width: 0, height: 0, contentHash: null })
  if (!ACCEPTED.includes(file.type)) return fail('Use a JPEG, PNG or WebP photo.')
  if (file.size > MAX_INPUT_BYTES) return fail(`Too large (${(file.size / 1048576).toFixed(0)} MB). The limit is 40 MB.`)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return fail('This file could not be read as an image.')
  }
  const { width, height } = bitmap
  bitmap.close()
  if (Math.min(width, height) < MIN_SOURCE) return fail(`Too small (${width} × ${height}). Use a larger photo.`)
  // crypto.subtle exists only on https and localhost
  const contentHash = crypto.subtle ? hex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())) : null
  return { error: null, width, height, contentHash }
}

export interface Prepared {
  file: File
  perceptualHash: string | null
  note: string
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not resize this photo.'))), type, quality),
  )

/**
 * Turns a picked photo into the square upload. A photo that is already a big enough square
 * is kept byte for byte; anything else is cropped (centred, or to the chosen crop).
 */
export async function prepareSquare(source: File, crop: Crop | null): Promise<Prepared> {
  const bitmap = await createImageBitmap(source)
  try {
    const area = crop ?? centreCrop(bitmap.width, bitmap.height)
    const hash = differenceHash(bitmap, area)
    const untouched = !crop && bitmap.width === bitmap.height && bitmap.width >= OUTPUT_MIN && source.size <= MAX_BYTES
    if (untouched) return { file: source, perceptualHash: hash, note: '' }

    const side = Math.min(OUTPUT_MAX, Math.max(OUTPUT_MIN, Math.round(area.size)))
    const blob = await toBlob(draw(bitmap, side, side, area).canvas, 'image/jpeg', 0.92)
    const name = source.name.replace(/\.[^.]+$/, '') || 'photo'
    return {
      file: new File([blob], `${name}-square.jpg`, { type: 'image/jpeg' }),
      perceptualHash: hash,
      note: area.size < OUTPUT_MIN ? 'Small photo, enlarged to 1080 px. It may look soft.' : '',
    }
  } finally {
    bitmap.close()
  }
}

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
