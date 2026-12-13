begin;

update public.exercise_catalog
set animation_path = null
where (id, animation_path) in (
  ('bench-press', 'v1/bench-press.gif'),
  ('flat-dumbbell-press', 'v1/flat-dumbbell-press.gif'),
  ('incline-dumbbell-press', 'v1/incline-dumbbell-press.gif'),
  ('lat-pulldown', 'v1/lat-pulldown.gif'),
  ('seated-cable-row', 'v1/seated-cable-row.gif')
);

update public.exercise_catalog
set animation_path = 'v1/dumbbell-shoulder-press.gif'
where id = 'dumbbell-shoulder-press';

commit;
