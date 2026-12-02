import { supabase } from './supabaseClient'

// Download the saved versions of one workspace, newest first
export async function fetchVersions(userId, workspaceId) {
  const { data, error } = await supabase
    .from('workspace_versions')
    .select('id, version, title, task_status, content, device_id, created_at')
    .eq('user_id', userId)
    .eq('workspace_id', workspaceId)
    .eq('deleted', false)
    .order('id', { ascending: false })
    .limit(50)

  if (error) throw error
  return data
}