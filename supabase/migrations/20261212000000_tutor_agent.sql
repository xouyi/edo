-- Applied by `edo site setup` inside one transaction: no begin/commit here.
-- edo: the tutor becomes an agent. Chat messages can carry quoted lesson passages, attached images and the
-- record of what the tutor did (tool calls, notes saved for the coding agent, practice questions), and the
-- owner's browser session may store and remove chat images in the private edo-assets bucket, under
-- <user>/chat/ only. Nothing is granted to anon; lesson content stays read-only for the browser.

alter table edo.chat_messages
  -- quoted lesson passages the learner attached: ["text", ...]
  add column quotes jsonb not null default '[]'::jsonb,
  -- attached images: [{ key, mediaType, size }]; objects live in edo-assets at <user>/chat/<lesson id>/<key>
  add column images jsonb not null default '[]'::jsonb,
  -- tutor turns: [{ id, tool, label, summary, ok, ... }] shown as tool activity and "saved for your agent" chips
  add column activity jsonb not null default '[]'::jsonb;

alter table edo.chat_messages
  add constraint chat_messages_quotes_array check (jsonb_typeof(quotes) = 'array' and jsonb_array_length(quotes) <= 8),
  add constraint chat_messages_images_array check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 4),
  add constraint chat_messages_activity_array check (jsonb_typeof(activity) = 'array' and jsonb_array_length(activity) <= 40);

-- Chat images: written and deleted by the owner's own session (no service role), only inside <user>/chat/.
-- Reading is already covered by "edo-assets owner read" (everything under the user's own prefix).
create policy "edo-assets owner chat insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'edo-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] = 'chat'
  );
create policy "edo-assets owner chat delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'edo-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] = 'chat'
  );

-- (Supabase already grants authenticated table access on storage.objects; row-level security does the restricting.)
