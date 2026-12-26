/** Headline for whichever memory is in the lens. */
export default function Caption({ number, total, text }: { number: number; total: number; text: string }) {
  const digits = Math.max(3, String(total).length)
  const pad = (n: number) => String(n).padStart(digits, '0')
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(max(env(safe-area-inset-top),12px)+56px)] px-6 [text-shadow:0_2px_12px_#000,0_0_4px_#000]">
      <p className="m-0 text-xs tracking-[0.2em] text-ash tabular-nums">
        <span className="text-paper">{pad(number)}</span> / {pad(total)}
      </p>
      <h1 key={text} aria-live="polite" className="rise m-0 mt-2 line-clamp-3 text-[1.9rem] leading-[1.12] font-bold text-balance">
        {text}
      </h1>
    </div>
  )
}
