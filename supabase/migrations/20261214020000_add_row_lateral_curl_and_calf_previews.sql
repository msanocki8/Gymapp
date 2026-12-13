update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('chest-supported-row', 'machine-lateral-raise', 'cable-biceps-curl', 'seated-calf-raise')
and animation_path is null;
