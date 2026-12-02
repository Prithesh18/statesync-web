-- StateSync Web: database setup for Supabase.
-- Run this once in the Supabase SQL Editor on a new project.

-- 1) Workspaces: one row per workspace per user
create table public.workspaces (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  title text not null default '',
  task_status text not null default 'To Do',
  content text not null default '',
  version integer not null default 1,
  device_id text,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Security: each user can only see and change their own rows
alter table public.workspaces enable row level security;

create policy "Users can read their own workspaces"
  on public.workspaces for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own workspaces"
  on public.workspaces for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own workspaces"
  on public.workspaces for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.workspaces to authenticated;

-- 2) Version history: one row per saved version of a workspace
create table public.workspace_versions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id text not null,
  version integer not null,
  title text not null default '',
  task_status text not null default 'To Do',
  content text not null default '',
  device_id text,
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create index workspace_versions_lookup
  on public.workspace_versions (user_id, workspace_id, id desc);

-- Users can only READ their own history. Nobody can edit it from the app.
alter table public.workspace_versions enable row level security;

create policy "Users can read their own history"
  on public.workspace_versions for select
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.workspace_versions to authenticated;

-- Every time a workspace is created or changed in the cloud,
-- the database saves a copy of it into the history.
create or replace function public.record_workspace_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.workspace_versions
    (user_id, workspace_id, version, title, task_status, content, device_id, deleted)
  values
    (new.user_id, new.id, new.version, new.title, new.task_status, new.content, new.device_id, new.deleted);
  return new;
end;
$$;

create trigger workspaces_record_version
  after insert or update on public.workspaces
  for each row execute function public.record_workspace_version();