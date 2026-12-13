begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-animations', 'exercise-animations', false, 5242880, array['image/gif'])
on conflict (id) do nothing;

drop policy if exists "Authenticated users can read exercise animations" on storage.objects;
create policy "Authenticated users can read exercise animations"
on storage.objects for select to authenticated
using (bucket_id = 'exercise-animations');

alter table public.exercise_catalog
  add column if not exists animation_path text;

update public.exercise_catalog as exercise
set animation_path = 'v1/' || exercise.id || '.gif'
where exercise.id in (
  'bench-press',
  'flat-dumbbell-press',
  'incline-dumbbell-press',
  'lat-pulldown',
  'seated-cable-row'
)
and exercise.animation_path is null;

commit;
