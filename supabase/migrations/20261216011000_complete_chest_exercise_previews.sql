update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('incline-barbell-press', 'machine-chest-dip', 'machine-incline-chest-press')
and animation_path is null;
