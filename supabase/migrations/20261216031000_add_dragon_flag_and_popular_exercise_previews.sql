update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in (
  'barbell-overhead-extension',
  'barbell-preacher-curl',
  'cable-chest-press',
  'cable-tricep-kickback',
  'cable-upright-row',
  'decline-bench-press-barbell',
  'dragon-flag',
  'dumbbell-front-raise',
  'ez-bar-curl',
  'rear-delt-fly',
  'ring-push-up',
  'skull-crusher',
  'spider-curl'
)
and animation_path is null;
