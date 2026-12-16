update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('dumbbell-fly', 'hanging-leg-raise')
and animation_path is null;
