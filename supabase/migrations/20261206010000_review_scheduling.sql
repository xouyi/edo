-- edo: spaced repetition starts only after a lesson is finished.
-- A card with due_at = null is "not scheduled yet": it exists (so quiz answers can be recorded)
-- but never shows up in the review queue. Marking the lesson done schedules it for the next day.

alter table public.quiz_cards alter column due_at drop not null;
alter table public.quiz_cards alter column due_at drop default;

drop index if exists public.quiz_cards_due_idx;
create index quiz_cards_due_idx on public.quiz_cards (user_id, due_at) where active and due_at is not null;

-- Existing rows: never-reviewed cards of unfinished lessons wait; those of finished lessons are due
-- one day after the lesson was finished.
update public.quiz_cards c set due_at = null
where c.reps = 0
  and not exists (select 1 from public.progress p where p.lesson_id = c.lesson_id and p.status = 'done');

update public.quiz_cards c set due_at = coalesce(p.finished_at, now()) + interval '1 day'
from public.progress p
where p.lesson_id = c.lesson_id and p.status = 'done' and c.reps = 0;

-- Finishing a lesson schedules its unscheduled cards: interval_days is at least 1, so the first
-- review is due the next day, not immediately. Already scheduled cards are left alone.
create or replace function public.edo_schedule_cards_on_done() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'done' then
    update quiz_cards
    set due_at = now() + make_interval(days => greatest(interval_days, 1))
    where lesson_id = new.lesson_id and user_id = new.user_id and due_at is null;
  end if;
  return new;
end;
$$;

create trigger progress_schedule_cards
  after insert or update of status on public.progress
  for each row execute function public.edo_schedule_cards_on_done();
