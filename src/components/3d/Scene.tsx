import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { useLayoutEffect, useState } from 'react'
import type { Rig } from '../../lib/rig'
import type { Photo } from '../../lib/types'
import FocusedPhoto from './FocusedPhoto'
import LensField from './LensField'

interface Props {
  rig: Rig
  photos: Photo[]
  focus: number | null
  onCentre: (photo: number) => void
  onProgress: (loaded: number) => void
  onContextLost: () => void
}

function SizeSync({ rig }: { rig: Rig }) {
  const size = useThree((s) => s.size)
  useLayoutEffect(() => {
    rig.size = { w: size.width, h: size.height }
  }, [rig, size])
  return null
}

export default function Scene({ rig, photos, focus, onCentre, onProgress, onContextLost }: Props) {
  const maxDpr = Math.min(window.devicePixelRatio, 1.75)
  const [dpr, setDpr] = useState(maxDpr)

  return (
    <Canvas
      dpr={dpr}
      linear
      flat
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.setClearColor('#000000')
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          onContextLost()
        })
      }}
    >
      {/* the lens is fill-rate bound, so resolution is the lever for slower phones */}
      <PerformanceMonitor onDecline={() => setDpr(Math.min(maxDpr, 1.2))} onIncline={() => setDpr(maxDpr)} />
      <SizeSync rig={rig} />
      <LensField rig={rig} photos={photos} onCentre={onCentre} onProgress={onProgress} />
      <FocusedPhoto rig={rig} photos={photos} focus={focus} />
    </Canvas>
  )
}
