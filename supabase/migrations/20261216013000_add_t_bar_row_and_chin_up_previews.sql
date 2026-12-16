update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('t-bar-row', 'chin-up')
and animation_path is null;
