update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('face-pull', 'preacher-curl')
and animation_path is null;
