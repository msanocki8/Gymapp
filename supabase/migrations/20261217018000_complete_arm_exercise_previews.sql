update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in (
  'close-grip-bench-press',
  'dips',
  'dumbbell-overhead-triceps-extension',
  'machine-biceps-curl',
  'machine-triceps-extension'
)
and animation_path is null;
