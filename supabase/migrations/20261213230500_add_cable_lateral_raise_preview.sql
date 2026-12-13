update public.exercise_catalog
set animation_path = 'v1/cable-lateral-raise.gif'
where id = 'cable-lateral-raise' and animation_path is null;
