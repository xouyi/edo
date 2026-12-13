-- Chat images are written and removed by the server only (service role), after it has checked size, count and real type.
-- The two policies below let ANY signed-in Supabase account write files under its own prefix straight through the Storage
-- API, past the site's access rule and limits. Reading the own prefix stays allowed ("edo-assets owner read").
drop policy if exists "edo-assets owner chat insert" on storage.objects;
drop policy if exists "edo-assets owner chat delete" on storage.objects;
