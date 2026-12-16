update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('incline-dumbbell-curl', 'lying-triceps-extension', 'concentration-curl')
and animation_path is null;
