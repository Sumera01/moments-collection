import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { DataTexture, MathUtils, NearestFilter, RGBAFormat, ShaderMaterial, Vector2 } from 'three'
import { nearestCell, photoAt, seed, type Field } from '../../lib/lens'
import { lensCentre, lensOf, type Rig } from '../../lib/rig'
import type { Photo } from '../../lib/types'
import { createAtlas } from './atlas'
import { lensFragment, quadVertex } from './lensShader'

const { damp } = MathUtils

function writeSlots(tex: DataTexture, field: Field) {
  const data = tex.image.data as Uint8Array
  field.slots.forEach((photo, k) => data.set([photo & 255, photo >> 8, 0, 255], k * 4))
  tex.needsUpdate = true
}

interface Props {
  rig: Rig
  photos: Photo[]
  onCentre: (photo: number) => void
  onProgress: (loaded: number) => void
}

/** The wall: momentum, magnetic settling, and one full-screen lens pass. */
export default function LensField({ rig, photos, onCentre, onProgress }: Props) {
  const gl = useThree((s) => s.gl)
  const [material, setMaterial] = useState<ShaderMaterial | null>(null)
  const slots = useRef<{ tex: DataTexture; field: Field } | null>(null)
  const callback = useRef(onProgress)
  callback.current = onProgress

  useEffect(() => {
    const atlas = createAtlas(photos, (n) => callback.current(n))
    const { cols, rows } = rig.field
    const tex = new DataTexture(new Uint8Array(cols * rows * 4), cols, rows, RGBAFormat)
    tex.minFilter = tex.magFilter = NearestFilter
    writeSlots(tex, rig.field)
    slots.current = { tex, field: rig.field }
    const mat = new ShaderMaterial({
      vertexShader: quadVertex,
      fragmentShader: lensFragment,
      depthTest: false,
      uniforms: {
        uAtlas: { value: atlas.texture },
        uSlots: { value: tex },
        uRes: { value: new Vector2(1, 1) },
        uDpr: { value: 1 },
        uCentre: { value: new Vector2() },
        uCam: { value: new Vector2() },
        uMin: { value: 13 },
        uMax: { value: 148 },
        uField: { value: new Vector2(cols, rows) },
        uPer: { value: atlas.per },
        uUvCell: { value: atlas.uvCell },
        uDim: { value: 0 },
        uFade: { value: 0 },
      },
    })
    setMaterial(mat)
    return () => {
      atlas.dispose()
      tex.dispose()
      mat.dispose()
    }
  }, [rig, photos])

  // the lens opens from flat to full strength on load
  const bloom = useRef(0.45)

  useFrame((_, delta) => {
    if (!material) return
    const dt = Math.min(delta, 1 / 30)
    const { view } = rig
    bloom.current = damp(bloom.current, 1, 2.2, dt)

    if (rig.glide) {
      view.x = damp(view.x, rig.glide.x, 6, dt)
      view.y = damp(view.y, rig.glide.y, 6, dt)
      if (Math.hypot(view.x - rig.glide.x, view.y - rig.glide.y) < 0.001) rig.glide = null
    } else if (!rig.dragging) {
      view.x += view.vx * dt
      view.y += view.vy * dt
      const friction = Math.exp(-2.8 * dt)
      view.vx *= friction
      view.vy *= friction
      if (Math.hypot(view.vx, view.vy) < 1.1) {
        // settle so that one memory always rests in the lens
        const s = seed(nearestCell(view.x, view.y))
        view.x = damp(view.x, s.x, 5, dt)
        view.y = damp(view.y, s.y, 5, dt)
        view.vx *= Math.exp(-6 * dt)
        view.vy *= Math.exp(-6 * dt)
      }
    }

    const u = material.uniforms
    // shuffle: sink to black, swap, rise again
    let fade = 1
    if (slots.current && rig.shuffleAt) {
      const t = (performance.now() - rig.shuffleAt) / 650
      if (t >= 0.5 && slots.current.field !== rig.field) {
        slots.current.field = rig.field
        writeSlots(slots.current.tex, rig.field)
      }
      if (t >= 1) rig.shuffleAt = 0
      else fade = Math.abs(t * 2 - 1)
    }

    const { w, h } = rig.size
    const c = lensCentre(w, h)
    const lens = lensOf(rig)
    u.uRes.value.set(w, h)
    u.uDpr.value = gl.getPixelRatio()
    u.uCentre.value.set(c.x, c.y)
    u.uCam.value.set(view.x, view.y)
    u.uMax.value = damp(u.uMax.value, lens.sMax * bloom.current * (0.75 + 0.25 * fade), 14, dt)
    u.uMin.value = damp(u.uMin.value, lens.sMin, 14, dt)
    u.uDim.value = damp(u.uDim.value, rig.focus === null ? 0 : 1, 5, dt)
    u.uFade.value = fade

    onCentre(photoAt(rig.field, nearestCell(view.x, view.y)))
  }, -1)

  if (!material) return null
  return (
    <mesh material={material} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  )
}
