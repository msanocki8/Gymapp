update public.exercise_catalog
set animation_path = 'v3/' || id || '.gif'
where id in ('deadlift', 'roman-chair-back-extension')
and animation_path is null;
