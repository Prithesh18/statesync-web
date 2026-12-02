import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'

// We remember the last signed-in user on this device, so the app can still
// open when there is no internet (Supabase can't check the session offline).
const CACHED_USER_KEY = 'statesync-cached-user'

function readCachedUser() {
  try {
    return JSON.parse(localStorage.getItem(CACHED_USER_KEY))
  } catch {
    return null
  }
}

function toSimpleUser(supabaseUser) {
  return { id: supabaseUser.id, email: supabaseUser.email }
}

export function useAuth() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Keep the same object if nothing changed (avoids needless re-renders)
    function rememberUser(supabaseUser) {
      const simple = toSimpleUser(supabaseUser)
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(simple))
      setUser((previous) =>
        previous && previous.id === simple.id && previous.email === simple.email
          ? previous
          : simple
      )
    }

    // 1) Who is signed in when the app opens?
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (data.session) {
          rememberUser(data.session.user)
        } else if (error || !navigator.onLine) {
          // Could not check (probably offline): trust the last signed-in user
          setUser(readCachedUser())
        }
        setLoading(false)
      })
      .catch(() => {
        setUser(readCachedUser())
        setLoading(false)
      })

    // 2) React when the user signs in or out
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        rememberUser(session.user)
      } else if (event === 'SIGNED_OUT') {
        localStorage.removeItem(CACHED_USER_KEY)
        setUser(null)
      }
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  async function signOut() {
    // scope "local" signs out on this device without needing the internet
    await supabase.auth.signOut({ scope: 'local' })
    localStorage.removeItem(CACHED_USER_KEY)
    setUser(null)
  }

  return { user, loading, signOut }
}