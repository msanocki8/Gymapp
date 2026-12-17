begin;

alter table public.exercise_catalog
  drop constraint if exists exercise_catalog_category_check;

update public.exercise_catalog
set category = case
  when primary_muscles @> array['Triceps']::text[] then 'Triceps'
  when primary_muscles @> array['Biceps']::text[] then 'Biceps'
  else 'Przedramię'
end
where category = 'Ramiona';

alter table public.exercise_catalog
  add constraint exercise_catalog_category_check
  check (category in ('Klatka', 'Plecy', 'Nogi', 'Barki', 'Biceps', 'Triceps', 'Przedramię', 'Core'));

commit;
