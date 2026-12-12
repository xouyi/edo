-- Applied by `edo site setup` inside one transaction: no begin/commit here.
-- edo: accounts. Prepares the site for opening sign-ups (EDO_SIGNUP=open):
--   1. every account may keep its own Claude API key, stored encrypted by the server; the browser can never read it;
--   2. rows that point at a lesson (or a quiz card) can only be written for a lesson (card) the user owns.
-- Nothing is granted to anon.

-- ---------------------------------------------------------------------------
-- 1. Per-user Claude API key
-- ---------------------------------------------------------------------------

create table edo.user_ai_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- AES-256-GCM under a key derived from EDO_SECRET, user id bound as associated data (see server/utils/sealed.ts).
  -- Written and read only by the server with the service role.
  ciphertext text not null check (char_length(ciphertext) between 40 and 4000),
  -- the last four characters of the key, for display ("key ending ...abcd")
  last4 text not null check (char_length(last4) = 4),
  added_at timestamptz not null default now()
);

alter table edo.user_ai_keys enable row level security;
create policy user_ai_keys_select on edo.user_ai_keys for select to authenticated using (user_id = auth.uid());

-- Column-level grant: a signed-in browser session may read who/when/last four, never the ciphertext, and cannot write at all.
revoke all on edo.user_ai_keys from public, anon, authenticated;
grant select (user_id, last4, added_at) on edo.user_ai_keys to authenticated;
grant all on edo.user_ai_keys to service_role;

-- ---------------------------------------------------------------------------
-- 2. Rows may only reference the user's own lessons and cards
-- ---------------------------------------------------------------------------
-- user_id = auth.uid() alone lets a user insert a row that points at someone else's lesson id. The id is a random uuid,
-- so this needs a leaked id, but the unique (lesson_id, question_id) key on quiz_cards would then collide with the push of
-- the real owner. With open sign-ups that is worth closing.

alter policy progress_own on edo.progress
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from edo.lessons l where l.id = lesson_id and l.user_id = auth.uid()));
alter policy feedback_own on edo.feedback
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from edo.lessons l where l.id = lesson_id and l.user_id = auth.uid()));
alter policy quiz_cards_own on edo.quiz_cards
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from edo.lessons l where l.id = lesson_id and l.user_id = auth.uid()));
alter policy chat_messages_own on edo.chat_messages
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from edo.lessons l where l.id = lesson_id and l.user_id = auth.uid()));
alter policy quiz_reviews_own on edo.quiz_reviews
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from edo.quiz_cards c where c.id = card_id and c.user_id = auth.uid()));
