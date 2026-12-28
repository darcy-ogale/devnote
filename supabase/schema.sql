-- DEVNOTE database for Supabase.
-- In your project open the SQL Editor, paste this whole file and press Run. Running it again is safe.
-- Every row belongs to one account, and Row Level Security lets each account reach only its own rows.

create table if not exists public.devnote_tasks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  title text not null default '',
  description text not null default '',
  category text not null default '',
  priority text not null default '',
  status text not null default '',
  due_date date,
  tags text[] not null default '{}',
  notes text not null default '',
  archived boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sample boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.devnote_bugs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  title text not null default '',
  description text not null default '',
  steps text not null default '',
  expected text not null default '',
  actual text not null default '',
  severity text not null default '',
  status text not null default '',
  date_reported date,
  date_fixed date,
  module text not null default '',
  tags text[] not null default '{}',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sample boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.devnote_updates (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  version text not null default '',
  title text not null default '',
  release_date date,
  description text not null default '',
  features text not null default '',
  improvements text not null default '',
  fixes text not null default '',
  other text not null default '',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sample boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.devnote_ideas (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  title text not null default '',
  description text not null default '',
  category text not null default '',
  priority text not null default '',
  status text not null default '',
  date_added date,
  tags text[] not null default '{}',
  notes text not null default '',
  task_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sample boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.devnote_notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  title text not null default '',
  content text not null default '',
  tags text[] not null default '{}',
  pinned boolean not null default false,
  viewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sample boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.devnote_activity (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  action text not null default '',
  type text not null default '',
  record_id text not null default '',
  title text not null default '',
  happened_at timestamptz not null default now(),
  sample boolean not null default false,
  primary key (user_id, id)
);

create table if not exists public.devnote_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  workspace_name text not null default 'DEVNOTE',
  owner_name text not null default '',
  theme text not null default 'light'
);

-- Copies of your data, saved before an import or "Delete all". The last 10 are kept.
create table if not exists public.devnote_backups (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  reason text not null default '',
  data jsonb not null
);
create index if not exists devnote_backups_user_id_idx on public.devnote_backups (user_id, id);

-- Security: a signed-in account reaches its own rows only. Visitors who are not signed in get nothing.
do $$
declare
  name text;
begin
  foreach name in array array['tasks', 'bugs', 'updates', 'ideas', 'notes', 'activity', 'settings', 'backups'] loop
    execute format('alter table public.devnote_%s enable row level security', name);
    execute format('drop policy if exists own_rows on public.devnote_%s', name);
    execute format(
      'create policy own_rows on public.devnote_%s for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', name);
    execute format('revoke all on public.devnote_%s from anon, authenticated', name);
    execute format('grant select, insert, update, delete on public.devnote_%s to authenticated', name);
  end loop;
end
$$;

-- Everything of yours, in one request.
create or replace function public.devnote_snapshot()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'tasks', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from public.devnote_tasks r where r.user_id = (select auth.uid())),
    'bugs', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from public.devnote_bugs r where r.user_id = (select auth.uid())),
    'updates', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from public.devnote_updates r where r.user_id = (select auth.uid())),
    'ideas', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from public.devnote_ideas r where r.user_id = (select auth.uid())),
    'notes', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from public.devnote_notes r where r.user_id = (select auth.uid())),
    'activity', (select coalesce(jsonb_agg(r order by r.happened_at desc), '[]') from public.devnote_activity r where r.user_id = (select auth.uid())),
    'settings', (select to_jsonb(s) from public.devnote_settings s where s.user_id = (select auth.uid()))
  )
$$;

-- Saves a set of changes. A function runs as one transaction: everything is saved, or nothing.
create or replace function public.devnote_apply(changes jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  kind text;
  target text;
  item jsonb;
  columns text;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  if changes ? 'backup' then
    insert into public.devnote_backups (user_id, reason, data)
    values (me, changes -> 'backup' ->> 'reason', changes -> 'backup' -> 'data');
    delete from public.devnote_backups
    where user_id = me
      and id not in (select b.id from public.devnote_backups b where b.user_id = me order by b.id desc limit 10);
  end if;

  foreach kind in array array['tasks', 'bugs', 'updates', 'ideas', 'notes', 'activity'] loop
    target := format('public.devnote_%s', kind);

    execute format('delete from %s where user_id = $2 and id in (select value::uuid from jsonb_array_elements_text($1))', target)
      using coalesce(changes -> 'delete' -> kind, '[]'), me;

    -- Whatever a request says, new rows belong to the person making it.
    execute format(
      'insert into %s select * from jsonb_populate_recordset(null::%s,
         (select coalesce(jsonb_agg(value || jsonb_build_object(''user_id'', $2)), ''[]'') from jsonb_array_elements($1)))',
      target, target
    ) using coalesce(changes -> 'insert' -> kind, '[]'), me;

    -- An update writes only the columns it carries, so changes made elsewhere to other columns stay.
    for item in select value from jsonb_array_elements(coalesce(changes -> 'update' -> kind, '[]')) loop
      select string_agg(quote_ident(key), ', ') into columns
      from jsonb_object_keys(item) as key where key not in ('id', 'user_id');
      if columns is not null then
        execute format(
          'update %s as t set (%s) = (select %s from jsonb_populate_record(t, $1)) where t.user_id = $2 and t.id = ($1 ->> ''id'')::uuid',
          target, columns, columns
        ) using item, me;
      end if;
    end loop;
  end loop;

  if changes ? 'settings' then
    insert into public.devnote_settings (user_id, workspace_name, owner_name, theme)
    values (me, changes #>> '{settings,workspace_name}', changes #>> '{settings,owner_name}', changes #>> '{settings,theme}')
    on conflict (user_id) do update
    set workspace_name = excluded.workspace_name, owner_name = excluded.owner_name, theme = excluded.theme;
  end if;
end
$$;

revoke execute on function public.devnote_snapshot(), public.devnote_apply(jsonb) from public, anon;
grant execute on function public.devnote_snapshot(), public.devnote_apply(jsonb) to authenticated;

notify pgrst, 'reload schema';
