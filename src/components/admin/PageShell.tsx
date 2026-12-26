import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../../lib/supabase'

export default function PageShell({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto flex h-full max-w-md flex-col">
      <header className="flex items-center justify-between gap-2 px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3">
        <h1 className="m-0 text-2xl font-bold">{title}</h1>
        <nav className="flex gap-4 text-sm text-ash">
          {title !== 'Upload' && <Link to="/upload">Upload</Link>}
          {title !== 'Admin' && <Link to="/admin">Admin</Link>}
          <Link to="/">View</Link>
          <button type="button" onClick={() => db().auth.signOut()}>Sign out</button>
        </nav>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6">{children}</main>
      {footer && <footer className="border-t border-white/10 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),12px)]">{footer}</footer>}
    </div>
  )
}
