-- edo: initial schema. Single-owner system: every row belongs to one auth user.
-- Everything lives in the dedicated schema `edo` (exposed through the Data API; `edo site setup` does that).
-- The CLI API runs with the service role and filters by the API key's owner;
-- the browser only ever sees rows through RLS (user_id = auth.uid()).
-- Applied by `edo site setup` as the postgres role, one transaction per file: no begin/commit here.

create schema if not exists edo;

-- A non-public schema has no default privileges on Supabase: everything is granted explicitly below.
-- anon gets nothing (closed system). Later migrations get service_role access to new objects by default.
grant usage on schema edo to authenticated, service_role;
alter default privileges in schema edo grant all on tables to service_role;
alter default privileges in schema edo grant all on sequences to service_role;
alter default privileges in schema edo grant execute on functions to service_role;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table edo.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  prefix text not null,
  key_hash text not null unique check (key_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index api_keys_user_idx on edo.api_keys (user_id);

create table edo.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  description text not null default '',
  language text not null default 'tr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

create table edo.lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references edo.projects (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  current_version_id uuid,
  -- number of the current version, copied for listings
  version int not null default 0,
  -- listing fields copied from the latest version
  title text not null,
  summary text not null default '',
  tags text[] not null default '{}',
  level text not null default 'intermediate',
  minutes int not null default 5,
  kind text not null default 'project' check (kind in ('project', 'research')),
  sort_order double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, slug)
);
create index lessons_project_idx on edo.lessons (project_id, sort_order nulls last, created_at);
create index lessons_user_idx on edo.lessons (user_id);

create table edo.lesson_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references edo.lessons (id) on delete cascade,
  version int not null check (version >= 1),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  frontmatter jsonb not null,
  body text not null,
  quiz jsonb,
  -- [{ path, sha256, size, contentType }]; objects live in the edo-assets bucket
  files jsonb not null default '[]'::jsonb,
  change_note text,
  created_at timestamptz not null default now(),
  unique (lesson_id, version)
);
create index lesson_versions_user_idx on edo.lesson_versions (user_id);

alter table edo.lessons
  add constraint lessons_current_version_fk
  foreign key (current_version_id) references edo.lesson_versions (id) on delete set null
  deferrable initially deferred;

create table edo.progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references edo.lessons (id) on delete cascade,
  status text not null default 'unread' check (status in ('unread', 'reading', 'done')),
  last_version_read int,
  scroll_position real not null default 0 check (scroll_position >= 0 and scroll_position <= 1),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);

create table edo.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references edo.lessons (id) on delete cascade,
  version int not null,
  kind text not null check (kind in ('confused', 'note', 'request', 'quiz_miss')),
  quote text,
  comment text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index feedback_lesson_idx on edo.feedback (lesson_id, created_at);
create index feedback_open_idx on edo.feedback (user_id) where resolved_at is null;

create table edo.quiz_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references edo.lessons (id) on delete cascade,
  question_id text not null,
  due_at timestamptz not null default now(),
  interval_days int not null default 0,
  ease real not null default 2.5,
  reps int not null default 0,
  lapses int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (lesson_id, question_id)
);
create index quiz_cards_due_idx on edo.quiz_cards (user_id, due_at) where active;

create table edo.quiz_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id uuid not null references edo.quiz_cards (id) on delete cascade,
  version int not null,
  answer jsonb,
  correct boolean not null,
  grade smallint not null check (grade between 0 and 5),
  created_at timestamptz not null default now()
);
create index quiz_reviews_card_idx on edo.quiz_reviews (card_id, created_at);

create table edo.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references edo.lessons (id) on delete cascade,
  version int not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index chat_messages_lesson_idx on edo.chat_messages (lesson_id, created_at);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table edo.api_keys enable row level security;
alter table edo.projects enable row level security;
alter table edo.lessons enable row level security;
alter table edo.lesson_versions enable row level security;
alter table edo.progress enable row level security;
alter table edo.feedback enable row level security;
alter table edo.quiz_cards enable row level security;
alter table edo.quiz_reviews enable row level security;
alter table edo.chat_messages enable row level security;

-- Lesson content is written only by the push API (service role): the browser may read it.
create policy projects_select on edo.projects for select to authenticated using (user_id = auth.uid());
create policy lessons_select on edo.lessons for select to authenticated using (user_id = auth.uid());
create policy lesson_versions_select on edo.lesson_versions for select to authenticated using (user_id = auth.uid());

-- Keys: the owner can list, create and revoke. Lookups by hash use the service role.
create policy api_keys_select on edo.api_keys for select to authenticated using (user_id = auth.uid());
create policy api_keys_insert on edo.api_keys for insert to authenticated with check (user_id = auth.uid());
create policy api_keys_update on edo.api_keys for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Learner state: full access to own rows.
create policy progress_own on edo.progress for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy feedback_own on edo.feedback for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy quiz_cards_own on edo.quiz_cards for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy quiz_reviews_own on edo.quiz_reviews for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy chat_messages_own on edo.chat_messages for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on edo.projects, edo.lessons, edo.lesson_versions to authenticated;
grant select, insert, update on edo.api_keys to authenticated;
grant select, insert, update, delete on edo.progress, edo.feedback, edo.quiz_cards,
  edo.quiz_reviews, edo.chat_messages to authenticated;
grant all on all tables in schema edo to service_role;

-- ---------------------------------------------------------------------------
-- Atomic push of one lesson version (called by the API with the service role)
-- ---------------------------------------------------------------------------

create or replace function edo.edo_push_version(
  p_user uuid,
  p_project_slug text,
  p_lesson_slug text,
  p_content_hash text,
  p_frontmatter jsonb,
  p_body text,
  p_quiz jsonb,
  p_files jsonb,
  p_change_note text
) returns table (out_created boolean, out_version int, out_lesson_id uuid)
language plpgsql
security invoker
set search_path = edo, pg_temp
as $$
declare
  v_project uuid;
  v_lesson edo.lessons%rowtype;
  v_latest_hash text;
  v_new_version int;
  v_version_id uuid;
  v_question_ids text[];
begin
  select id into v_project from edo.projects where user_id = p_user and slug = p_project_slug;
  if v_project is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;

  -- Create the lesson row on first push, then lock it so concurrent pushes serialise.
  insert into edo.lessons (user_id, project_id, slug, title)
  values (p_user, v_project, p_lesson_slug, p_frontmatter ->> 'title')
  on conflict (project_id, slug) do nothing;

  select * into v_lesson from edo.lessons
  where project_id = v_project and slug = p_lesson_slug and user_id = p_user
  for update;

  if v_lesson.current_version_id is not null then
    select content_hash into v_latest_hash from edo.lesson_versions where id = v_lesson.current_version_id;
    if v_latest_hash = p_content_hash then
      return query select false, v_lesson.version, v_lesson.id;
      return;
    end if;
  end if;

  v_new_version := coalesce((select max(lv.version) from edo.lesson_versions lv where lv.lesson_id = v_lesson.id), 0) + 1;

  insert into edo.lesson_versions (user_id, lesson_id, version, content_hash, frontmatter, body, quiz, files, change_note)
  values (p_user, v_lesson.id, v_new_version, p_content_hash, p_frontmatter, p_body, p_quiz,
          coalesce(p_files, '[]'::jsonb), nullif(p_change_note, ''))
  returning id into v_version_id;

  update edo.lessons set
    current_version_id = v_version_id,
    version = v_new_version,
    title = p_frontmatter ->> 'title',
    summary = coalesce(p_frontmatter ->> 'summary', ''),
    tags = coalesce(array(select jsonb_array_elements_text(coalesce(p_frontmatter -> 'tags', '[]'::jsonb))), '{}'),
    level = coalesce(p_frontmatter ->> 'level', 'intermediate'),
    minutes = coalesce((p_frontmatter ->> 'minutes')::int, 5),
    kind = coalesce(p_frontmatter ->> 'kind', 'project'),
    sort_order = (p_frontmatter ->> 'order')::double precision,
    updated_at = now()
  where id = v_lesson.id;

  -- Quiz cards follow the question ids of the newest version.
  if p_quiz is not null then
    select coalesce(array_agg(q ->> 'id'), '{}') into v_question_ids
    from jsonb_array_elements(coalesce(p_quiz -> 'questions', '[]'::jsonb)) q;
  else
    v_question_ids := '{}';
  end if;

  insert into edo.quiz_cards (user_id, lesson_id, question_id)
  select p_user, v_lesson.id, qid from unnest(v_question_ids) as qid
  on conflict (lesson_id, question_id) do update set active = true;

  update edo.quiz_cards set active = false
  where lesson_id = v_lesson.id and active and not (question_id = any (v_question_ids));

  -- A finished lesson stays done; lessons.version > progress.last_version_read marks it as updated.
  return query select true, v_new_version, v_lesson.id;
end;
$$;

revoke all on function edo.edo_push_version(uuid, text, text, text, jsonb, text, jsonb, jsonb, text)
  from public, anon, authenticated;
grant execute on function edo.edo_push_version(uuid, text, text, text, jsonb, text, jsonb, jsonb, text)
  to service_role;

-- Belt and braces: the unauthenticated role has no access to anything in edo.
revoke all on all tables in schema edo from anon;
revoke all on all functions in schema edo from anon;

-- ---------------------------------------------------------------------------
-- Storage: private bucket, readable only under the owner's own prefix
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('edo-assets', 'edo-assets', false)
on conflict (id) do nothing;

-- Objects are written by the API (service role, bypasses RLS). Path: <user>/<project>/<lesson>/<sha256><ext>.
create policy "edo-assets owner read" on storage.objects for select to authenticated
  using (bucket_id = 'edo-assets' and (storage.foldername(name))[1] = auth.uid()::text);
