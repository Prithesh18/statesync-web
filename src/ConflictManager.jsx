import { useState } from 'react'
import { createWorkspace, getDeviceId } from './workspace'
import { fromRemote } from './sync'
import ConflictDialog from './ConflictDialog'

function ConflictManager({ user, workspaces, setWorkspaces }) {
  const [resolvingId, setResolvingId] = useState(null) // which conflict is open

  // Every workspace of this user that has a conflict waiting
  const conflicted = workspaces.filter((w) => w.userId === user.id && w.conflict)
  const target = conflicted.find((w) => w.id === resolvingId)

  function resolve(choice) {
    const id = target.id
    const remote = target.conflict // the cloud copy

    // Take the cloud's version for this workspace
    const useTheirs = (w) =>
      w.id === id ? { ...w, ...fromRemote(remote), conflict: null } : w

    if (choice === 'mine') {
      // Keep my text. Pretend I saw the cloud version and edited on top of it,
      // so the next sync uploads mine over it.
      setWorkspaces((list) =>
        list.map((w) =>
          w.id === id
            ? {
                ...w,
                conflict: null,
                syncedVersion: remote.version,
                version: Math.max(w.version, remote.version) + 1,
                deviceId: getDeviceId(),
              }
            : w
        )
      )
    } else if (choice === 'theirs') {
      setWorkspaces((list) => list.map(useTheirs))
    } else {
      // Keep both: the cloud version stays here, mine becomes a new workspace
      const copy = {
        ...createWorkspace(user.id, `${target.title || 'Untitled'} (my copy)`),
        taskStatus: target.taskStatus,
        content: target.content,
      }
      setWorkspaces((list) => [...list.map(useTheirs), copy])
    }

    // Open the next conflict if there is one, otherwise close the dialog
    const next = conflicted.find((w) => w.id !== id)
    setResolvingId(next ? next.id : null)
  }

  return (
    <>
      {conflicted.length > 0 && (
        <div className="conflict-banner">
          <span>
            {conflicted.length === 1
              ? '1 workspace was'
              : `${conflicted.length} workspaces were`}{' '}
            edited in two places. Choose which version to keep.
          </span>
          <button className="btn" onClick={() => setResolvingId(conflicted[0].id)}>
            Review
          </button>
        </div>
      )}

      {target && (
        <ConflictDialog
          workspace={target}
          onResolve={resolve}
          onClose={() => setResolvingId(null)}
        />
      )}
    </>
  )
}

export default ConflictManager