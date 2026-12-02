import { useState, useEffect, useRef } from 'react'
import { pushWorkspace, pullWorkspaces, mergeRemote, isPending } from './sync'

const SYNC_INTERVAL = 5000 // look for changes every 5 seconds

export function useSync({ user, isLoaded, isOnline, workspaces, setWorkspaces }) {
  const [syncState, setSyncState] = useState('idle') // 'idle' | 'syncing' | 'error'
  const [lastSyncedAt, setLastSyncedAt] = useState(null)
  const [firstSyncDone, setFirstSyncDone] = useState(false)

  // Refs always hold the newest values, so timers never use old ones
  const workspacesRef = useRef(workspaces)
  const onlineRef = useRef(isOnline)
  const busyRef = useRef(false)
  const syncNowRef = useRef(() => {})

  const mine = workspaces.filter((w) => w.userId === user.id)
  const pendingCount = mine.filter((w) => isPending(w) && !w.conflict).length
  const conflictCount = mine.filter((w) => w.conflict).length
  useEffect(() => {
    workspacesRef.current = workspaces
  }, [workspaces])

  useEffect(() => {
    onlineRef.current = isOnline
  }, [isOnline])

  async function syncNow() {
    if (busyRef.current || !onlineRef.current) return
    busyRef.current = true

    try {
      // 1) PUSH: upload workspaces that have changes waiting
      const pending = workspacesRef.current.filter(
        (w) => w.userId === user.id && isPending(w) && !w.conflict
      )
      if (pending.length > 0) setSyncState('syncing')

      for (const workspace of pending) {
        const result = await pushWorkspace(workspace, user.id)

        setWorkspaces((list) =>
          list.map((w) => {
            if (w.id !== workspace.id) return w
            if (result.ok) return { ...w, syncedVersion: result.version }
            if (result.missing) return { ...w, syncedVersion: 0 }
            return { ...w, conflict: result.remote }
          })
        )
      }

      // 2) PULL: download what changed elsewhere
      const remote = await pullWorkspaces(user.id)
      setWorkspaces((list) => mergeRemote(list, remote, user.id))

      setLastSyncedAt(Date.now())
      setSyncState('idle')
    } catch (error) {
      console.error('Sync failed:', error)
      setSyncState('error')
    } finally {
      busyRef.current = false
      setFirstSyncDone(true)
    }
  }

  // Keep a reference to the newest syncNow (declared before the triggers below)
  useEffect(() => {
    syncNowRef.current = syncNow
  })

  // Trigger 1: sync when loaded, when we come back online, and every few seconds
  useEffect(() => {
    if (!isLoaded) return
    syncNowRef.current()
    const timer = setInterval(() => syncNowRef.current(), SYNC_INTERVAL)
    return () => clearInterval(timer)
  }, [isLoaded, isOnline, user.id])

  // Trigger 2: sync shortly after the user stops editing
  useEffect(() => {
    if (!isLoaded || !isOnline || pendingCount === 0) return
    const timer = setTimeout(() => syncNowRef.current(), 1500)
    return () => clearTimeout(timer)
  }, [workspaces, isLoaded, isOnline, pendingCount])

  return { syncState, lastSyncedAt, firstSyncDone, pendingCount, conflictCount }
}