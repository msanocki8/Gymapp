update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where category = 'Core'
  and id in (
    'cable-woodchop',
    'crunch',
    'dead-bug',
    'machine-ab-crunch',
    'pallof-press',
    'plank',
    'rotary-torso',
    'russian-twist',
    'side-plank'
  )
  and animation_path is null;
