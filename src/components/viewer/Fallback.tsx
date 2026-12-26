import type { Photo } from '../../lib/types'

/** Shown when WebGL is unavailable or the GPU context is lost. */
export default function Fallback({ photos }: { photos: Photo[] }) {
  return (
    <main className="h-full snap-y snap-mandatory overflow-y-auto">
      {photos.map((p) => (
        <figure key={p.id} className="m-0 flex h-full snap-center flex-col items-center justify-center gap-5 px-5">
          <img src={p.displayUrl} alt={p.caption} loading="lazy" className="aspect-square w-full object-cover" />
          <figcaption className="text-center text-lg font-bold">{p.caption}</figcaption>
        </figure>
      ))}
    </main>
  )
}
