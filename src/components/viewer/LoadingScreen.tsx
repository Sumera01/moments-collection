export default function LoadingScreen({ progress }: { progress: number }) {
  const done = progress >= 1
  return (
    <div
      aria-hidden={done}
      className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black transition-opacity duration-1000 ${done ? 'opacity-0' : 'opacity-100'}`}
    >
      <h1 className="m-0 font-sans text-2xl font-bold">Moments Collection</h1>
      <div className="h-px w-32 bg-white/10">
        <div className="h-px origin-left bg-paper transition-transform duration-300" style={{ transform: `scaleX(${progress})` }} />
      </div>
    </div>
  )
}
