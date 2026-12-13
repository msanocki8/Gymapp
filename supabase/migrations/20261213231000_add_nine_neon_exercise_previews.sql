update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in (
  'triceps-pushdown', 'barbell-curl', 'seated-leg-curl',
  'leg-extension', 'leg-press', 'barbell-hip-thrust',
  'cable-crunch', 'calf-raise', 'hack-squat'
)
and animation_path is null;
