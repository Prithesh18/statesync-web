function formatTime(value) {
  return new Date(value).toLocaleTimeString()
}

// One labelled field, with a "different" tag when the two versions disagree
function Field({ label, different, children }) {
  return (
    <div className="version-field">
      <p className="label">
        {label} {different && <span className="diff-tag">different</span>}
      </p>
      {children}
    </div>
  )
}

// Shows one version (yours or the other device's)
function VersionCard({ heading, subtitle, data, other }) {
  const differs = (key) => !other.deleted && data[key] !== other[key]

  return (
    <div className="version-card">
      <h3>{heading}</h3>
      <p className="version-sub">{subtitle}</p>

      {data.deleted ? (
        <p className="version-deleted">This version was deleted.</p>
      ) : (
        <>
          <Field label="Title" different={differs('title')}>
            <p className="version-title">{data.title || 'Untitled'}</p>
          </Field>
          <Field label="Status" different={differs('taskStatus')}>
            <p>{data.taskStatus}</p>
          </Field>
          <Field label="Text" different={differs('content')}>
            <pre className="version-text">{data.content || '(empty)'}</pre>
          </Field>
        </>
      )}
    </div>
  )
}

function ConflictDialog({ workspace, onResolve, onClose }) {
  const theirs = workspace.conflict // the copy from the cloud

  return (
    <div
      className="dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-title"
    >
      <div className="dialog">
        <h2 id="conflict-title">This workspace was edited in two places</h2>
        <p className="dialog-intro">
          Both versions are safe for now. Choose the one you want to keep.
        </p>

        <div className="version-grid">
          <VersionCard
            heading="Your version"
            subtitle={`This device · version ${workspace.version}`}
            data={workspace}
            other={theirs}
          />
          <VersionCard
            heading="Other device"
            subtitle={`Saved to the cloud at ${formatTime(theirs.updatedAt)}`}
            data={theirs}
            other={workspace}
          />
        </div>

        <div className="dialog-actions">
          <button className="btn" onClick={() => onResolve('mine')}>
            Keep my version
          </button>
          <button className="btn" onClick={() => onResolve('theirs')}>
            Keep the other version
          </button>
          {!workspace.deleted && (
            <button className="btn btn-secondary" onClick={() => onResolve('both')}>
              Keep both
            </button>
          )}
          <button className="link-button" onClick={onClose}>
            Decide later
          </button>
        </div>

        <p className="dialog-help">
          &quot;Keep both&quot; keeps the other device&apos;s version here and saves yours
          as a new workspace called &quot;{workspace.title || 'Untitled'} (my copy)&quot;.
        </p>
      </div>
    </div>
  )
}

export default ConflictDialog