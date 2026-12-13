-- edo: per-account quotas and length limits.
-- The numbers live in the site (server/utils/quota.ts) and are passed in; this file only provides the counting and an
-- atomic, race-free check at the one place content is written by the service role (the push).
-- Applied by `edo site setup`, one transaction per file: no begin/commit here.

-- ---------------------------------------------------------------------------
-- Length limits on text the browser role can write directly (row-level security does not limit size).
-- Generous: well above what the site's own routes write, so nothing legitimate is refused.
-- ---------------------------------------------------------------------------

alter table edo.api_keys
  add constraint api_keys_prefix_len check (char_length(prefix) <= 32);
alter table edo.feedback
  add constraint feedback_quote_len check (char_length(quote) <= 4000),
  add constraint feedback_comment_len check (char_length(comment) <= 4000);
alter table edo.chat_messages
  add constraint chat_messages_content_len check (char_length(content) <= 60000),
  add constraint chat_messages_quotes_size check (octet_length(quotes::text) <= 20000),
  add constraint chat_messages_images_size check (octet_length(images::text) <= 4000),
  add constraint chat_messages_activity_size check (octet_length(activity::text) <= 200000);
alter table edo.quiz_cards
  add constraint quiz_cards_question_id_len check (char_length(question_id) <= 200);
alter table edo.quiz_reviews
  add constraint quiz_reviews_answer_size check (octet_length(answer::text) <= 20000);

-- ---------------------------------------------------------------------------
-- What an account stores, counted from the database (never by listing the bucket).
-- Bytes = lesson files (each distinct sha256 once per lesson, as in Storage) + lesson text (body, quiz)
--         + chat text + chat images.
-- ---------------------------------------------------------------------------

create index if not exists chat_messages_user_idx on edo.chat_messages (user_id);

create or replace function edo.edo_account_bytes(p_user uuid) returns bigint
language sql stable
set search_path = edo, pg_temp
as $$
  select
    coalesce((select sum(sz) from (
      select max((f ->> 'size')::bigint) as sz
      from edo.lesson_versions lv, jsonb_array_elements(lv.files) f
      where lv.user_id = p_user
      group by lv.lesson_id, f ->> 'sha256'
    ) d), 0)
    + coalesce((select sum(octet_length(body) + coalesce(octet_length(quiz::text), 0)) from edo.lesson_versions where user_id = p_user), 0)
    + coalesce((select sum(octet_length(content)) from edo.chat_messages where user_id = p_user), 0)
    + coalesce((select sum((i ->> 'size')::bigint) from edo.chat_messages m, jsonb_array_elements(m.images) i where m.user_id = p_user), 0)
$$;

create or replace function edo.edo_usage(p_user uuid)
returns table (projects int, lessons int, active_keys int, open_feedback int, storage_bytes bigint)
language sql stable
set search_path = edo, pg_temp
as $$
  select
    (select count(*)::int from edo.projects where user_id = p_user),
    (select count(*)::int from edo.lessons where user_id = p_user),
    (select count(*)::int from edo.api_keys where user_id = p_user and revoked_at is null),
    (select count(*)::int from edo.feedback where user_id = p_user and resolved_at is null and kind <> 'quiz_miss'),
    edo.edo_account_bytes(p_user)
$$;

-- ---------------------------------------------------------------------------
-- Push with limits. Same as edo_push_version, plus: the account's pushes are serialised (advisory lock), and when the
-- push created a version that goes over a limit it is refused and everything it did is rolled back.
-- A null limit means "no limit" (owner accounts). SQLSTATE EDQ01, message quota_exceeded:<what>.
-- ---------------------------------------------------------------------------

create or replace function edo.edo_push_quota(
  p_user uuid,
  p_project_slug text,
  p_lesson_slug text,
  p_content_hash text,
  p_frontmatter jsonb,
  p_body text,
  p_quiz jsonb,
  p_files jsonb,
  p_change_note text,
  p_max_lessons int,
  p_max_versions int,
  p_max_bytes bigint
) returns table (out_created boolean, out_version int, out_lesson_id uuid)
language plpgsql
security invoker
set search_path = edo, pg_temp
as $$
declare
  r record;
begin
  perform pg_advisory_xact_lock(hashtextextended('edo_quota:' || p_user::text, 0));

  select * into r from edo.edo_push_version(p_user, p_project_slug, p_lesson_slug, p_content_hash, p_frontmatter,
                                            p_body, p_quiz, p_files, p_change_note);

  if r.out_created then
    if p_max_versions is not null and r.out_version > p_max_versions then
      raise exception 'quota_exceeded:versions' using errcode = 'EDQ01';
    end if;
    if p_max_lessons is not null and r.out_version = 1
       and (select count(*) from edo.lessons where user_id = p_user) > p_max_lessons then
      raise exception 'quota_exceeded:lessons' using errcode = 'EDQ01';
    end if;
    if p_max_bytes is not null and edo.edo_account_bytes(p_user) > p_max_bytes then
      raise exception 'quota_exceeded:storage' using errcode = 'EDQ01';
    end if;
  end if;

  return query select r.out_created, r.out_version, r.out_lesson_id;
end;
$$;

-- Server only (the service role): they take any user id.
revoke all on function edo.edo_account_bytes(uuid) from public, anon, authenticated;
revoke all on function edo.edo_usage(uuid) from public, anon, authenticated;
revoke all on function edo.edo_push_quota(uuid, text, text, text, jsonb, text, jsonb, jsonb, text, int, int, bigint)
  from public, anon, authenticated;
grant execute on function edo.edo_account_bytes(uuid) to service_role;
grant execute on function edo.edo_usage(uuid) to service_role;
grant execute on function edo.edo_push_quota(uuid, text, text, text, jsonb, text, jsonb, jsonb, text, int, int, bigint)
  to service_role;
