// Helpers for saving, loading and deleting workspaces in IndexedDB.

const DB_NAME = 'statesync-db'
const DB_VERSION = 1
// The store is still called 'projects' so data saved in earlier steps keeps loading.
const STORE_NAME = 'projects'

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// One helper that does the open -> run -> close work for every action
async function runRequest(mode, makeRequest) {
  const db = await openDatabase()

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode)
    const request = makeRequest(tx.objectStore(STORE_NAME))

    tx.oncomplete = () => {
      db.close()
      resolve(request.result)
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error)
    }
    tx.onabort = () => {
      db.close()
      reject(tx.error)
    }
  })
}

// Save (or update) one workspace. Returns the time it was saved.
export async function saveWorkspace(workspace) {
  const updatedAt = Date.now()
  await runRequest('readwrite', (store) => store.put({ ...workspace, updatedAt }))
  return updatedAt
}

// Load every saved workspace (an empty list if none)
export function loadAllWorkspaces() {
  return runRequest('readonly', (store) => store.getAll())
}

// Delete one workspace by its id
export function deleteWorkspace(id) {
  return runRequest('readwrite', (store) => store.delete(id))
}