update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('dumbbell-curl', 'straight-arm-pulldown', 'machine-shoulder-press', 'horizontal-leg-press')
and animation_path is null;
