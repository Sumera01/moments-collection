import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { LinearFilter, MathUtils, Mesh, ShaderMaterial, Texture, TextureLoader, Vector2 } from 'three'
import { lensR, seed } from '../../lib/lens'
import { focusFrame, lensCentre, lensOf, type Rig } from '../../lib/rig'
import type { Photo } from '../../lib/types'
import { cardFragment, cardVertex } from './lensShader'

const { clamp, damp, lerp } = MathUtils
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/**
 * The lifted photo: rises out of its cell in the lens. Its large image is loaded only
 * while needed and disposed afterwards.
 */
export default function FocusedPhoto({ rig, photos, focus }: { rig: Rig; photos: Photo[]; focus: number | null }) {
  const mesh = useRef<Mesh>(null)
  const t = useRef(0)
  const texture = useRef<Texture | null>(null)
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: cardVertex,
        fragmentShader: cardFragment,
        transparent: true,
        depthTest: false,
        uniforms: {
          uMap: { value: null },
          uRes: { value: new Vector2(1, 1) },
          uPos: { value: new Vector2() },
          uSide: { value: 1 },
          uRadius: { value: 0 },
          uAlpha: { value: 0 },
        },
      }),
    [],
  )

  const release = () => {
    texture.current?.dispose()
    texture.current = null
    material.uniforms.uMap.value = null
  }

  useEffect(() => {
    if (focus === null) return
    let alive = true
    let sharp = false
    const loader = new TextureLoader()
    const load = (url: string, isDisplay: boolean) =>
      loader.load(url, (tex) => {
        if (!alive || (!isDisplay && sharp)) return tex.dispose()
        sharp ||= isDisplay
        tex.flipY = false
        tex.generateMipmaps = false
        tex.minFilter = LinearFilter
        const first = texture.current?.userData.photo !== focus
        tex.userData.photo = focus
        release()
        texture.current = tex
        material.uniforms.uMap.value = tex
        if (first && t.current > 0.9) material.uniforms.uAlpha.value = 0.15 // cross-fade on prev/next
      })
    load(photos[focus].thumbnailUrl, false)
    load(photos[focus].displayUrl, true)
    return () => {
      alive = false
    }
  }, [focus, photos, material])

  useEffect(() => () => { release(); material.dispose() }, [material])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 30)
    const open = rig.focus !== null
    t.current = clamp(t.current + (open ? dt : -dt) / 0.7, 0, 1)
    const u = material.uniforms
    mesh.current!.visible = t.current > 0 && !!texture.current
    if (t.current === 0) {
      if (!open) release()
      return
    }

    const { w, h } = rig.size
    const c = lensCentre(w, h)
    const lens = lensOf(rig)
    const s = seed(rig.focusCell)
    const dx = s.x - rig.view.x
    const dy = s.y - rig.view.y
    const l = Math.hypot(dx, dy)
    const r = l > 0 ? lensR(lens, l) / l : 0
    const target = focusFrame(w, h)
    const e = ease(t.current)
    u.uRes.value.set(w, h)
    u.uPos.value.set(lerp(c.x + dx * r, w / 2, e), lerp(c.y + dy * r, target.centreY, e))
    u.uSide.value = lerp(lens.sMax * 0.9, target.side, e)
    u.uRadius.value = lerp(lens.sMax * 0.2, 14, e)
    u.uAlpha.value = damp(u.uAlpha.value, Math.min(1, e * 5), 12, dt)
  })

  return (
    <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={1} visible={false}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  )
}
