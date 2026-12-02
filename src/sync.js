// Talking to Supabase: upload (push), download (pull) and merging.

import { supabase } from './supabaseClient'
import { DEFAULT_VIEW } from './workspace'

const TABLE = 'workspaces'

// Has this workspace got changes the cloud doesn't know about yet?
export function isPending(workspace) {
  return workspace.version !== workspace.syncedVersion
}

// Do two copies hold the same work?
function sameContent(a, b) {
  return (
    a.title === b.title &&
    a.taskStatus === b.taskStatus &&
    a.content === b.content &&
    a.deleted === b.deleted
  )
}

// A database row -> the shape our app uses
function rowToRemote(row) {
  return {
    id: row.id,
    title: row.title,
    taskStatus: row.task_status,
    content: row.content,
    version: row.version,
    deviceId: row.device_id,
    deleted: row.deleted,
    updatedAt: row.updated_at,
  }
}

// Our workspace -> a database row
function workspaceToRow(workspace, userId) {
  return {
    user_id: userId,
    id: workspace.id,
    title: workspace.title,
    task_status: workspace.taskStatus,
    content: workspace.content,
    version: workspace.version,
    device_id: workspace.deviceId,
    deleted: workspace.deleted,
    updated_at: new Date().toISOString(),
  }
}

// Download all of this user's workspaces
export async function pullWorkspaces(userId) {
  const { data, error } = await supabase.from(TABLE).select('*').eq('user_id', userId)
  if (error) throw error
  return data.map(rowToRemote)
}

// Upload one workspace.
// Returns { ok: true, version }, { ok: false, missing: true } or { ok: false, remote }
export async function pushWorkspace(workspace, userId) {
  const row = workspaceToRow(workspace, userId)

  if (workspace.syncedVersion === 0) {
    // Never uploaded before: create it
    const { error } = await supabase.from(TABLE).insert(row)
    if (!error) return { ok: true, version: workspace.version }
    if (error.code !== '23505') throw error // 23505 = "already exists"
  } else {
    // Only update if the cloud still has the version we last saw
    const { data, error } = await supabase
      .from(TABLE)
      .update(row)
      .eq('user_id', userId)
      .eq('id', workspace.id)
      .eq('version', workspace.syncedVersion)
      .select()

    if (error) throw error
    if (data.length === 1) return { ok: true, version: workspace.version }
  }

  // The cloud copy is not what we expected. Look at it.
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('user_id', userId)
    .eq('id', workspace.id)
    .maybeSingle()

  if (error) throw error
  if (!data) return { ok: false, missing: true } // row vanished: upload it again

  const remote = rowToRemote(data)

  // Our own earlier upload arrived but we never heard back: nothing to resolve
  if (remote.version === workspace.version && sameContent(workspace, remote)) {
    return { ok: true, version: remote.version }
  }

  return { ok: false, remote }
}

// Copy the cloud's values onto a local workspace shape
export function fromRemote(remote) {
  return {
    id: remote.id,
    title: remote.title,
    taskStatus: remote.taskStatus,
    content: remote.content,
    deleted: remote.deleted,
    version: remote.version,
    syncedVersion: remote.version,
    deviceId: remote.deviceId,
  }
}

// Combine what the cloud has with what we have locally.
// Never overwrites unsynced local work: it flags a conflict instead.
export function mergeRemote(list, remoteRows, userId) {
  const next = [...list]
  let changed = false

  for (const remote of remoteRows) {
    const index = next.findIndex((w) => w.id === remote.id)
    const local = index === -1 ? null : next[index]

    // New to this device: add it (unless it was already deleted)
    if (!local) {
      if (!remote.deleted) {
        next.push({
          ...fromRemote(remote),
          userId,
          conflict: null,
          view: { ...DEFAULT_VIEW },
        })
        changed = true
      }
      continue
    }

    if (local.conflict) continue // already waiting for the user to choose
    if (remote.version <= local.syncedVersion) continue // cloud hasn't changed

    if (isPending(local)) {
      // Both sides changed
      if (sameContent(local, remote)) {
        next[index] = { ...local, version: remote.version, syncedVersion: remote.version }
      } else {
        next[index] = { ...local, conflict: remote }
      }
    } else {
      // Only the cloud changed: take its version
      next[index] = { ...local, ...fromRemote(remote), conflict: null }
    }
    changed = true
  }

  return changed ? next : list
}