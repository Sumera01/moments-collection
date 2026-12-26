import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { db, isConfigured } from '../../lib/supabase'

const Centered = ({ children }: { children: ReactNode }) => (
  <main className="mx-auto flex h-full max-w-md flex-col justify-center gap-4 overflow-y-auto px-6">{children}</main>
)

function SignIn() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    const { error } = await db().auth.signInWithPassword({
      email: String(form.get('email')),
      password: String(form.get('password')),
    })
    setBusy(false)
    setError(error?.message ?? '')
  }

  return (
    <Centered>
      <h1 className="m-0 text-2xl font-bold">Sign in</h1>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input name="email" type="email" autoComplete="username" placeholder="Email" aria-label="Email" required />
        <input name="password" type="password" autoComplete="current-password" placeholder="Password" aria-label="Password" required />
        {error && <p role="alert" className="m-0 text-sm text-[#ff8a7e]">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </Centered>
  )
}

/** UI gate only. The real protection is row level security in the database. */
export default function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [admin, setAdmin] = useState<boolean | null>(null)
  const userId = session?.user.id

  useEffect(() => {
    if (!isConfigured) return
    const { data } = db().auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    setAdmin(null)
    if (!userId) return
    let alive = true
    db().rpc('is_admin').then(({ data }) => alive && setAdmin(data === true))
    return () => {
      alive = false
    }
  }, [userId])

  if (!isConfigured)
    return (
      <Centered>
        <h1 className="m-0 text-2xl font-bold">Connect Supabase first</h1>
        <p className="m-0 text-ash">Copy .env.example to .env, add your project URL and anon key, then restart. The README has the full steps.</p>
        <Link to="/" className="btn">Back to the collection</Link>
      </Centered>
    )
  if (session === undefined || (session && admin === null)) return <Centered><p className="text-center text-ash">Loading…</p></Centered>
  if (!session) return <SignIn />
  if (!admin)
    return (
      <Centered>
        <h1 className="m-0 text-2xl font-bold">No access</h1>
        <p className="m-0 text-ash">{session.user.email} is signed in but is not an administrator.</p>
        <button className="btn" onClick={() => db().auth.signOut()}>Sign out</button>
      </Centered>
    )
  return children
}
