update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in (
  'close-grip-lat-pulldown',
  'db-svend-press',
  'decline-db-fly',
  'inverted-row',
  'rack-pull',
  'reverse-grip-lat-pulldown'
)
and animation_path is null;
