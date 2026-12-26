import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isConfigured, supabase } from '../../lib/supabase'

/** Small, quiet entry point to the admin pages. Hidden while a photo is open. */
export default function AdminLink({ hidden }: { hidden: boolean }) {
  const [signedIn, setSignedIn] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!isConfigured || !supabase) return
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session))
  }, [])

  if (hidden) return null
  const pos = 'absolute left-3 bottom-[max(env(safe-area-inset-bottom),12px)] z-[5] flex items-center gap-2'

  return (
    <div className={pos}>
      {signedIn ? (
        <button type="button" aria-label="Admin menu" aria-expanded={open} className="ui-button !size-10 opacity-40" onClick={() => setOpen((o) => !o)}>
          <Lock open />
        </button>
      ) : (
        <Link to="/admin" aria-label="Admin sign in" className="ui-button !size-10 opacity-40">
          <Lock />
        </Link>
      )}
      {signedIn && open && (
        <nav className="flex gap-1 rounded-full border border-white/15 bg-black/70 px-1 text-sm backdrop-blur">
          <Link to="/upload" className="px-3 py-2">Upload</Link>
          <Link to="/admin" className="px-3 py-2">Admin</Link>
        </nav>
      )}
    </div>
  )
}

function Lock({ open }: { open?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d={open ? 'M8 11V8a4 4 0 0 1 7.5-2' : 'M8 11V8a4 4 0 0 1 8 0v3'} />
    </svg>
  )
}
