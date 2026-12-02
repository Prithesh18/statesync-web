import { useState } from 'react'
import { supabase } from './supabaseClient'
import { useOnlineStatus } from './useOnlineStatus'

function Auth() {
  const [mode, setMode] = useState('signin') // 'signin' or 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const isOnline = useOnlineStatus()

  async function handleSubmit(e) {
    e.preventDefault()
    setMessage('')

    if (!isOnline) {
      setMessage('You are offline. Signing in needs an internet connection.')
      return
    }

    setIsBusy(true)

    const credentials = { email, password }
    const { data, error } =
      mode === 'signup'
        ? await supabase.auth.signUp(credentials)
        : await supabase.auth.signInWithPassword(credentials)

    if (error) {
      setMessage(error.message)
    } else if (mode === 'signup' && !data.session) {
      // Only happens if "Confirm email" is still turned on in Supabase
      setMessage('Account created. Check your email to confirm it, then sign in.')
    }
    // On success with a session, useAuth notices and shows the app automatically.

    setIsBusy(false)
  }

  function switchMode() {
    setMode(mode === 'signin' ? 'signup' : 'signin')
    setMessage('')
  }

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={handleSubmit}>
        <h1>StateSync Web</h1>
        <p className="auth-subtitle">Websites that resume themselves</p>

        <h2>{mode === 'signin' ? 'Sign in' : 'Create your account'}</h2>

        <label className="label" htmlFor="auth-email">
          Email
        </label>
        <input
          id="auth-email"
          className="auth-input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />

        <label className="label" htmlFor="auth-password">
          Password (at least 6 characters)
        </label>
        <input
          id="auth-password"
          className="auth-input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          minLength={6}
          required
        />

        {message && <p className="auth-message">{message}</p>}

        <button className="btn auth-submit" type="submit" disabled={isBusy}>
          {isBusy ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>

        <button type="button" className="link-button" onClick={switchMode}>
          {mode === 'signin'
            ? 'New here? Create an account'
            : 'Already have an account? Sign in'}
        </button>
      </form>
    </div>
  )
}

export default Auth