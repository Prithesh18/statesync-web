// Helpers that describe what a "workspace" looks like.

const DEVICE_KEY = 'statesync-device-id'

function randomId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

// A random ID that identifies this browser. Created once, then reused.
export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_KEY)

  if (!id) {
    id = `device-${randomId()}`
    localStorage.setItem(DEVICE_KEY, id)
  }

  return id
}

// "view" = where the user was: cursor position and editor scroll position
export const DEFAULT_VIEW = { cursorStart: 0, cursorEnd: 0, scrollTop: 0 }

// Make a brand new workspace for a user
export function createWorkspace(userId, title) {
  return {
    id: `workspace-${randomId()}`,
    userId, // who owns it
    title,
    taskStatus: 'To Do',
    content: '',
    version: 1, // goes up by 1 on every real edit
    syncedVersion: 0, // the cloud version we last agreed on (0 = never uploaded)
    deviceId: getDeviceId(), // which device made the last edit
    deleted: false, // deleting is just a flag, so it can sync
    conflict: null, // holds the cloud copy if both sides changed
    view: { ...DEFAULT_VIEW },
  }
}

// Convert anything saved earlier (older steps) to the current shape
export function normalizeWorkspace(saved, userId) {
  return {
    id: saved.id,
    userId: saved.userId ?? userId,
    title: saved.title ?? saved.projectTitle ?? 'Untitled workspace',
    taskStatus: saved.taskStatus ?? 'To Do',
    content: saved.content ?? '',
    version: saved.version ?? 1,
    syncedVersion: saved.syncedVersion ?? 0,
    deviceId: saved.deviceId ?? getDeviceId(),
    deleted: saved.deleted ?? false,
    conflict: saved.conflict ?? null,
    view: { ...DEFAULT_VIEW, ...saved.view },
  }
}