import { useState, useEffect } from 'react'
import { fetchVersions } from './history'
import { getDeviceId } from './workspace'

function formatDateTime(value) {
  return new Date(value).toLocaleString()
}

// A "History" button plus the window it opens
function VersionHistory({ user, workspace, isOnline, onRestore }) {
  const [isOpen, setIsOpen] = useState(false)
  const [versions, setVersions] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [status, setStatus] = useState('idle') // 'idle' | 'loading' | 'ready' | 'error'

  // Load the history each time the window opens
  useEffect(() => {
    if (!isOpen || !isOnline) return

    let cancelled = false
    setStatus('loading')

    fetchVersions(user.id, workspace.id)
      .then((rows) => {
        if (cancelled) return
        setVersions(rows)
        setSelectedId(rows[0]?.id ?? null)
        setStatus('ready')
      })
      .catch((error) => {
        console.error('Could not load history:', error)
        if (!cancelled) setStatus('error')
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, isOnline, user.id, workspace.id])

  const selected = versions.find((v) => v.id === selectedId)

  // Is this saved version the same as what is open right now?
  function isCurrent(version) {
    return (
      version.title === workspace.title &&
      version.task_status === workspace.taskStatus &&
      version.content === workspace.content
    )
  }

  function handleRestore() {
    if (!selected) return
    if (!window.confirm('Replace the current workspace with this version?')) return

    onRestore(selected)
    setIsOpen(false)
  }

  return (
    <>
      <button className="btn btn-secondary" onClick={() => setIsOpen(true)}>
        History
      </button>

      {isOpen && (
        <div
          className="dialog-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-title"
        >
          <div className="dialog">
            <h2 id="history-title">Version history</h2>
            <p className="dialog-intro">
              Every change saved to the cloud is kept here. Pick a version to preview it.
            </p>

            {!isOnline && (
              <p className="auth-message">Version history needs an internet connection.</p>
            )}
            {isOnline && status === 'loading' && <p className="dialog-intro">Loading...</p>}
            {isOnline && status === 'error' && (
              <p className="auth-message">
                Could not load the history. Check your connection and try again.
              </p>
            )}
            {isOnline && status === 'ready' && versions.length === 0 && (
              <p className="dialog-intro">No saved versions yet. Edit the workspace first.</p>
            )}

            {isOnline && status === 'ready' && versions.length > 0 && (
              <div className="history-grid">
                <ul className="history-list">
                  {versions.map((v) => (
                    <li key={v.id}>
                      <button
                        className={`history-item ${v.id === selectedId ? 'active' : ''}`}
                        onClick={() => setSelectedId(v.id)}
                      >
                        <span className="history-time">{formatDateTime(v.created_at)}</span>
                        <span className="history-meta">
                          {v.device_id === getDeviceId() ? 'This device' : 'Another device'}
                          {' · '}version {v.version}
                          {isCurrent(v) && <span className="current-tag">current</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>

                {selected && (
                  <div className="version-card">
                    <h3>{selected.title || 'Untitled'}</h3>
                    <p className="version-sub">Status: {selected.task_status}</p>
                    <pre className="version-text">{selected.content || '(empty)'}</pre>
                  </div>
                )}
              </div>
            )}

            <div className="dialog-actions">
              <button
                className="btn"
                onClick={handleRestore}
                disabled={!selected || isCurrent(selected)}
              >
                Restore this version
              </button>
              <button className="link-button" onClick={() => setIsOpen(false)}>
                Close
              </button>
            </div>

            <p className="dialog-help">
              Restoring saves the old version as a new edit. The version you replace stays
              in this list once it has synced. Changes that have not synced yet are not
              listed.
            </p>
          </div>
        </div>
      )}
    </>
  )
}

export default VersionHistory