update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('dumbbell-row', 'single-arm-cable-row', 'assisted-pull-up')
and animation_path is null;
