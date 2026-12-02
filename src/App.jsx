import { useState, useEffect, useRef, useCallback } from 'react'
import { saveWorkspace, loadAllWorkspaces } from './db'
import { createWorkspace, normalizeWorkspace, getDeviceId } from './workspace'
import { isPending } from './sync'
import { useOnlineStatus } from './useOnlineStatus'
import { useSync } from './useSync'
import './App.css'
import ConflictManager from './ConflictManager'
import VersionHistory from './VersionHistory'

const STATUS_OPTIONS = ['To Do', 'In Progress', 'Done']
const ACTIVE_KEY = 'statesync-active-project' // remembers which workspace was open

const SAVE_LABELS = {
  loading: { text: 'Loading...', className: 'is-saving' },
  saving: { text: 'Saving...', className: 'is-saving' },
  saved: { text: 'Saved locally', className: '' },
  error: { text: 'Save failed', className: 'is-error' },
}

function formatTime(time) {
  return new Date(time).toLocaleTimeString()
}

function App({ user, onSignOut }) {
  const [workspaces, setWorkspaces] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const [saveState, setSaveState] = useState('loading')
  const [lastSavedAt, setLastSavedAt] = useState(null)
  const isOnline = useOnlineStatus()

  const saveTimers = useRef({}) // one local-save timer per workspace
  const workspacesRef = useRef([]) // always holds the latest workspaces
  const persistedRef = useRef(new Map()) // the copy of each workspace we last saved
  const editorRef = useRef(null) // points at the text editor
  const loadStarted = useRef(false)

  // Cloud sync (see useSync.js)
  const { syncState, lastSyncedAt, firstSyncDone, pendingCount, conflictCount } = useSync({
    user,
    isLoaded,
    isOnline,
    workspaces,
    setWorkspaces,
  })

  // Deleted workspaces stay in the list (so the deletion can sync) but are hidden
  const visibleWorkspaces = workspaces.filter((w) => !w.deleted)
  const visibleCount = visibleWorkspaces.length
  const activeWorkspace =
    visibleWorkspaces.find((w) => w.id === activeId) ?? visibleWorkspaces[0]
  const currentId = activeWorkspace?.id

  // Save one workspace to IndexedDB after 500ms of no changes
  const saveLater = useCallback((id) => {
    clearTimeout(saveTimers.current[id])
    setSaveState('saving')

    saveTimers.current[id] = setTimeout(async () => {
      const workspace = workspacesRef.current.find((w) => w.id === id)
      if (!workspace) {
        setSaveState('saved')
        return
      }

      try {
        const time = await saveWorkspace(workspace)
        setLastSavedAt(time)
        setSaveState('saved')
      } catch {
        setSaveState('error')
      }
    }, 500)
  }, [])

  // Keep workspacesRef up to date
  useEffect(() => {
    workspacesRef.current = workspaces
  }, [workspaces])

  // 1) When the app opens: load this user's saved workspaces (runs once)
  useEffect(() => {
    if (loadStarted.current) return
    loadStarted.current = true

    loadAllWorkspaces()
      .then((saved) => {
        // This user's workspaces, plus old ones saved before login existed
        const mine = saved.filter((s) => !s.userId || s.userId === user.id)
        const list = mine.map((record) => normalizeWorkspace(record, user.id))

        // Records that already have the new fields don't need saving again
        mine.forEach((record, index) => {
          if (record.userId && record.syncedVersion !== undefined) {
            persistedRef.current.set(list[index].id, list[index])
          }
        })

        const visible = list.filter((w) => !w.deleted)
        const remembered = localStorage.getItem(ACTIVE_KEY)
        const startId = visible.some((w) => w.id === remembered)
          ? remembered
          : (visible[0]?.id ?? null)

        const newest = mine.reduce((latest, r) => Math.max(latest, r.updatedAt ?? 0), 0)

        setWorkspaces(list)
        setActiveId(startId)
        setLastSavedAt(newest || null)
        setSaveState('saved')
        setIsLoaded(true)
      })
      .catch(() => setSaveState('error'))
  }, [user.id])

  // 2) Save to IndexedDB whenever any workspace changes (edits, sync results...)
  useEffect(() => {
    if (!isLoaded) return

    workspaces.forEach((workspace) => {
      if (persistedRef.current.get(workspace.id) === workspace) return
      persistedRef.current.set(workspace.id, workspace)
      saveLater(workspace.id)
    })
  }, [workspaces, isLoaded, saveLater])

  // 3) Remember which workspace is open
  useEffect(() => {
    if (currentId) localStorage.setItem(ACTIVE_KEY, currentId)
  }, [currentId])

  // 4) No workspace at all? Make a first one. On a new device we wait for the
  //    first sync, because your workspaces may be waiting in the cloud.
  useEffect(() => {
    if (!isLoaded || visibleCount > 0) return
    if (isOnline && !firstSyncDone) return

    const starter = createWorkspace(user.id, 'My First Workspace')
    setWorkspaces((list) => [...list, starter])
    setActiveId(starter.id)
  }, [isLoaded, visibleCount, isOnline, firstSyncDone, user.id])

  // 5) When a workspace opens: put the cursor and scroll position back
  useEffect(() => {
    const editor = editorRef.current
    const workspace = workspacesRef.current.find((w) => w.id === currentId)
    if (!editor || !workspace) return

    editor.focus({ preventScroll: true })
    editor.setSelectionRange(workspace.view.cursorStart, workspace.view.cursorEnd)
    editor.scrollTop = workspace.view.scrollTop
  }, [currentId])

  // A REAL edit (title, status or text): raises the version number
  function updateActive(changes) {
    setWorkspaces((list) =>
      list.map((w) =>
        w.id === currentId
          ? { ...w, ...changes, version: w.version + 1, deviceId: getDeviceId() }
          : w
      )
    )
  }

  // Cursor or scroll moved: saved on this device, but not a real edit
  function handleViewChange(e) {
    const newView = {
      cursorStart: e.target.selectionStart,
      cursorEnd: e.target.selectionEnd,
      scrollTop: e.target.scrollTop,
    }
    const oldView = activeWorkspace.view

    if (
      oldView.cursorStart === newView.cursorStart &&
      oldView.cursorEnd === newView.cursorEnd &&
      oldView.scrollTop === newView.scrollTop
    ) {
      return
    }

    setWorkspaces((list) =>
      list.map((w) => (w.id === currentId ? { ...w, view: newView } : w))
    )
  }

  function handleNewWorkspace() {
    const workspace = createWorkspace(user.id, 'Untitled workspace')
    setWorkspaces((list) => [...list, workspace])
    setActiveId(workspace.id)
  }

  // Deleting = marking as deleted (a real edit, so it syncs to other devices)
  function handleDelete(id) {
    if (!window.confirm('Delete this workspace? This cannot be undone.')) return

    setWorkspaces((list) =>
      list.map((w) =>
        w.id === id
          ? { ...w, deleted: true, version: w.version + 1, deviceId: getDeviceId() }
          : w
      )
    )
  }

  // Show a message until the workspaces have loaded
  if (!activeWorkspace) {
    return (
      <div className="app-message">
        {saveState === 'error'
          ? 'Could not open local storage in this browser.'
          : 'Loading your workspaces...'}
      </div>
    )
  }

  const { title, taskStatus, content, version, conflict } = activeWorkspace
  const characterCount = content.length
  const wordCount = content.trim() === '' ? 0 : content.trim().split(/\s+/).length
  const saveLabel = SAVE_LABELS[saveState]

  // Text and colour for the sync badge
  let syncLabel = { text: 'Synced', className: '' }
  if (conflictCount > 0) {
    syncLabel = { text: 'Conflict', className: 'is-error' }
  } else if (syncState === 'syncing') {
    syncLabel = { text: 'Syncing...', className: 'is-saving' }
  } else if (syncState === 'error') {
    syncLabel = { text: 'Sync failed, will retry', className: 'is-error' }
  } else if (pendingCount > 0) {
    syncLabel = { text: `${pendingCount} waiting to sync`, className: 'is-saving' }
  } else if (!lastSyncedAt) {
    syncLabel = { text: 'Not synced yet', className: 'is-saving' }
  }

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <h1>StateSync Web</h1>
          <p>Websites that resume themselves</p>
        </div>

        <div className="save-area">
          <div className="badges">
            <div className={`net-status ${isOnline ? '' : 'is-offline'}`}>
              <span className="save-dot"></span>
              {isOnline ? 'Online' : 'Offline'}
            </div>
            <div className={`save-status ${saveLabel.className}`}>
              <span className="save-dot"></span>
              {saveLabel.text}
            </div>
            <div className={`save-status ${syncLabel.className}`}>
              <span className="save-dot"></span>
              {syncLabel.text}
            </div>
          </div>
          <p className="last-saved">
            Version {version}
            {lastSavedAt && ` · Last saved ${formatTime(lastSavedAt)}`}
            {lastSyncedAt && ` · Last synced ${formatTime(lastSyncedAt)}`}
          </p>
          <div className="user-row">
            <span>{user.email}</span>
            <button className="link-button" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      {!isOnline && (
        <div className="offline-banner">
          You are offline. Your work is still being saved on this device and will sync
          when you are back online.
        </div>
      )}

      <ConflictManager user={user} workspaces={workspaces} setWorkspaces={setWorkspaces} />

      <div className="layout">
        <aside className="card sidebar">
          <div className="sidebar-top">
            <h2>Workspaces</h2>
            <button className="btn" onClick={handleNewWorkspace}>
              + New
            </button>
          </div>

          <ul className="project-list">
            {visibleWorkspaces.map((w) => (
              <li key={w.id}>
                <button
                  className={`project-item ${w.id === currentId ? 'active' : ''}`}
                  onClick={() => setActiveId(w.id)}
                >
                  <span className="project-name">{w.title || 'Untitled'}</span>
                  <span className="project-meta">
                    {w.taskStatus}
                    {w.conflict ? ' · Conflict' : isPending(w) ? ' · Waiting to sync' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <main className="main">
          <section className="card">
            <div className="title-row">
              <div className="title-field">
                <label className="label" htmlFor="workspace-title">
                  Workspace title
                </label>
                <input
                  id="workspace-title"
                  className="title-input"
                  type="text"
                  value={title}
                  onChange={(e) => updateActive({ title: e.target.value })}
                  placeholder="Name your workspace"
                />
              </div>
                            <div className="title-actions">
                <VersionHistory
                  user={user}
                  workspace={activeWorkspace}
                  isOnline={isOnline}
                  onRestore={(version) =>
                    updateActive({
                      title: version.title,
                      taskStatus: version.task_status,
                      content: version.content,
                    })
                  }
                />
                <button className="btn btn-danger" onClick={() => handleDelete(currentId)}>
                  Delete
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="workspace-top">
              <h2>Workspace</h2>

              <div>
                <label className="label" htmlFor="task-status">
                  Task status
                </label>
                <select
                  id="task-status"
                  className="status-select"
                  value={taskStatus}
                  onChange={(e) => updateActive({ taskStatus: e.target.value })}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {conflict && (
              <p className="conflict-note">
                This workspace was changed on another device while you were also editing
                it. Both versions are kept safely. Use the red bar at the top of the page
                to choose which one to keep.
              </p>
            )}

            <label className="label" htmlFor="editor">
              Your work
            </label>
            <textarea
              key={currentId}
              ref={editorRef}
              id="editor"
              className="editor"
              value={content}
              onChange={(e) => updateActive({ content: e.target.value })}
              onSelect={handleViewChange}
              onScroll={handleViewChange}
              placeholder="Start typing here..."
            />
          </section>

          <section className="stats">
            <div className="stat">
              <span>Status</span>
              <strong>{taskStatus}</strong>
            </div>
            <div className="stat">
              <span>Words</span>
              <strong>{wordCount}</strong>
            </div>
            <div className="stat">
              <span>Characters</span>
              <strong>{characterCount}</strong>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}

export default App