import { useCallback, useMemo, useState } from 'react'
import Scene from '../components/3d/Scene'
import AdminLink from '../components/viewer/AdminLink'
import Caption from '../components/viewer/Caption'
import Fallback from '../components/viewer/Fallback'
import LoadingScreen from '../components/viewer/LoadingScreen'
import ViewerControls from '../components/viewer/ViewerControls'
import { useCameraControls } from '../hooks/useCameraControls'
import { usePhotoData } from '../hooks/usePhotoData'
import { usePhotoFocus } from '../hooks/usePhotoFocus'
import { makeField } from '../lib/lens'
import { createRig, recentre, type Rig } from '../lib/rig'
import type { Photo } from '../lib/types'
import Welcome from '../components/viewer/Welcome'

const hasWebGL = () => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

function Universe({ photos, onFail }: { photos: Photo[]; onFail: () => void }) {
  const rig: Rig = useMemo(() => createRig(photos.length), [photos])
  const { focus, select, close, step } = usePhotoFocus(rig, photos.length)
  const stage = useCameraControls(rig, { select, close, step })
  const [centre, setCentre] = useState(0)
  const [loaded, setLoaded] = useState(0)
  const shuffle = useCallback(() => {
    rig.field = makeField(photos.length)
    rig.shuffleAt = performance.now()
  }, [rig, photos])

  const shown = focus ?? centre

  return (
    <main className="relative h-full">
      <div ref={stage} className="stage absolute inset-0">
        <Scene rig={rig} photos={photos} focus={focus} onCentre={setCentre} onProgress={setLoaded} onContextLost={onFail} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-black/90 via-black/60 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 to-transparent" />
      <Caption number={shown + 1} total={photos.length} text={photos[shown].caption} />
      <ViewerControls
        focused={focus !== null}
        onShuffle={shuffle}
        onCentre={() => recentre(rig)}
        onClose={close}
        onStep={step}
      />
      <AdminLink hidden={focus !== null} />
      <LoadingScreen progress={loaded / photos.length} />
    </main>
  )
}

function Notice({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <main className="flex h-full flex-col items-center justify-center gap-6 px-8 text-center">
      <p className="m-0 text-lg font-bold text-balance">{text}</p>
      {action && (
        <button type="button" onClick={onAction} className="rounded-full border border-white/25 px-6 py-3">
          {action}
        </button>
      )}
    </main>
  )
}

function Gallery() {
  const data = usePhotoData()
  const [webgl, setWebgl] = useState(hasWebGL)

  if (data.status === 'loading') return <LoadingScreen progress={0} />
  if (data.status === 'error') return <Notice text="The memories could not be loaded." action="Try again" onAction={data.retry} />
  if (!data.photos.length) return <Notice text="No memories have been published yet." />
  return webgl ? <Universe photos={data.photos} onFail={() => setWebgl(false)} /> : <Fallback photos={data.photos} />
}

export default function Viewer() {
  return (
    <>
      <Gallery />
      <Welcome />
    </>
  )
}
