update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('barbell-shrug', 'dumbbell-pullover')
and animation_path is null;
