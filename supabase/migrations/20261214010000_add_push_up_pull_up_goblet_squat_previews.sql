update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('push-up', 'pull-up', 'goblet-squat')
and animation_path is null;
