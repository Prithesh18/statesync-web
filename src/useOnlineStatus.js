import { useState, useEffect } from 'react'

// Really tries to reach our server. Returns true if the server answers.
// (HEAD requests skip the service worker, so this always hits the network.)
async function canReachServer() {
  try {
    await fetch(`/index.html?ping=${Date.now()}`, {
      method: 'HEAD',
      cache: 'no-store',
    })
    return true
  } catch {
    return false
  }
}

// Returns true when we are online, false when offline.
export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine)

  useEffect(() => {
    async function check() {
      // If the browser already says offline, believe it
      if (!navigator.onLine) {
        setIsOnline(false)
        return
      }
      // Otherwise don't trust it: test the connection for real
      setIsOnline(await canReachServer())
    }

    check() // once right away
    const timer = setInterval(check, 3000) // then every 3 seconds

    window.addEventListener('online', check)
    window.addEventListener('offline', check)

    return () => {
      clearInterval(timer)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
    }
  }, [])

  return isOnline
}