import { useEffect, useRef, useState } from 'react'

// Edit these to change who people are told to contact.
const CONTACT = {
  email: 'hisums11@gmail.com',
  linkedinName: 'Sumera Shaikh',
  // Replace with your own profile address, e.g. https://www.linkedin.com/in/your-name
  linkedinUrl: 'https://www.linkedin.com/search/results/people/?keywords=Sumera%20Shaikh',
}

const KEY = 'moments.welcome.seen'
const seen = () => {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

const TINTS = ['#e8825a', '#7a4a6e', '#3d6d86', '#c4574a', '#eaa66b', '#5c7a4a', '#574a6b', '#9fc0c2']
// a wall of squares that fills in, hinting at what the gallery becomes
const CELLS = Array.from({ length: 84 }, (_, i) => ({
  tint: TINTS[(i * 7 + Math.floor(i / 6) * 3) % TINTS.length],
  delay: ((i * 37) % 84) * 40,
}))

/** Shown once per visit, on top of the gallery while it loads in the background. */
export default function Welcome() {
  const [phase, setPhase] = useState<'open' | 'leaving' | 'gone'>(seen() ? 'gone' : 'open')
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (phase === 'open') button.current?.focus({ preventScroll: true })
  }, [phase])

  if (phase === 'gone') return null

  const enter = () => {
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* private mode: the welcome simply shows again next visit */
    }
    setPhase('leaving')
    setTimeout(() => setPhase('gone'), 700)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Moments Collection"
      className={`fixed inset-0 z-50 overflow-hidden bg-black transition-opacity duration-700 ${phase === 'leaving' ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    >
      <div aria-hidden="true" className="absolute inset-0 grid grid-cols-6 content-start gap-1 p-1">
        {CELLS.map((c, i) => (
          <span key={i} className="welcome-cell aspect-square rounded-md" style={{ background: c.tint, animationDelay: `${c.delay}ms` }} />
        ))}
      </div>
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/70 to-black/95" />

      <div className="relative flex h-full flex-col justify-between px-6 pt-[max(env(safe-area-inset-top),28px)] pb-[max(env(safe-area-inset-bottom),24px)]">
        <p className="m-0 text-xs tracking-[0.28em] text-ash uppercase">A private photo universe</p>

        <div className="flex flex-col gap-5">
          <h1 className="m-0 text-[2.6rem] leading-[1.02] font-bold text-balance">Moments Collection</h1>
          <p className="m-0 max-w-[22rem] text-lg leading-snug text-paper/90 text-balance">
            Upload hundreds of your memories and watch them fill the grid. Drag, pinch and tap to wander through them.
          </p>
          <p className="m-0 text-sm text-ash">You are looking at a live demo.</p>
          <button ref={button} type="button" onClick={enter} className="btn btn-primary mt-1 w-full max-w-[22rem] !min-h-14 text-base">
            Enter the demo
          </button>
        </div>

        <div className="flex flex-col gap-2 border-t border-white/15 pt-4 text-sm">
          <p className="m-0 font-bold">Want one made with your own photos?</p>
          <p className="m-0 text-ash">Get in touch:</p>
          <a href={`mailto:${CONTACT.email}?subject=Moments%20Collection`} className="w-fit py-1 break-all underline underline-offset-4">
            {CONTACT.email}
          </a>
          <a href={CONTACT.linkedinUrl} target="_blank" rel="noopener noreferrer" className="w-fit py-1 underline underline-offset-4">
            LinkedIn · {CONTACT.linkedinName}
          </a>
        </div>
      </div>
    </div>
  )
}
