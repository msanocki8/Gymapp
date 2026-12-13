update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('machine-chest-press', 'cable-crossover', 'barbell-row', 'assisted-dip')
and animation_path is null;
