import App from './App'
import Auth from './Auth'
import { useAuth } from './useAuth'

// Decides what to show: loading, the sign-in form, or the app itself.
function AuthGate() {
  const { user, loading, signOut } = useAuth()

  if (loading) return <div className="app-message">Loading...</div>
  if (!user) return <Auth />

  return <App user={user} onSignOut={signOut} />
}

export default AuthGate