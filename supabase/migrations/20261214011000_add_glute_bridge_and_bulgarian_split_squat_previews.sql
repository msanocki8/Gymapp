update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('glute-bridge', 'bulgarian-split-squat')
and animation_path is null;
