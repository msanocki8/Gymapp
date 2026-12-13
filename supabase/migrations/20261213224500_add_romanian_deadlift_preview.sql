update public.exercise_catalog
set animation_path = 'v1/romanian-deadlift.gif'
where id = 'romanian-deadlift' and animation_path is null;
