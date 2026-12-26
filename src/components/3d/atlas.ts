import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three'
import type { Photo } from '../../lib/types'

/** Packs every thumbnail into one texture, so the whole wall is a single draw call. */
export function createAtlas(photos: Photo[], onProgress: (loaded: number) => void) {
  const size = photos.length <= 64 ? 2048 : 4096
  const per = Math.ceil(Math.sqrt(photos.length))
  const cell = Math.floor(size / per)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#141414'
  ctx.fillRect(0, 0, size, size)

  const texture = new CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = NoColorSpace
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.anisotropy = 4

  let timer = 0
  let loaded = 0
  let disposed = false
  const done = () => {
    loaded++
    // batch uploads: re-sending a large texture per image would stutter
    timer ||= window.setTimeout(() => {
      timer = 0
      texture.needsUpdate = true
      onProgress(loaded)
    }, 150)
  }

  photos.forEach((photo, i) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      if (disposed) return
      ctx.drawImage(img, (i % per) * cell, Math.floor(i / per) * cell, cell, cell)
      done()
    }
    img.onerror = () => !disposed && done()
    img.src = photo.thumbnailUrl
  })

  return {
    texture,
    per,
    uvCell: cell / size,
    dispose() {
      disposed = true
      clearTimeout(timer)
      texture.dispose()
    },
  }
}
