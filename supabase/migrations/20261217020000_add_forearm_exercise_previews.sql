update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in (
  'dead-hang',
  'dumbbell-farmers-walk',
  'ez-bar-reverse-curl',
  'plate-pinch',
  'reverse-wrist-curl',
  'wrist-curl',
  'wrist-roller'
)
and animation_path is null;
