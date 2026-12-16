begin;

update public.exercise_catalog
set animation_path = 'v1/' || id || '.gif'
where id in ('arnold-press', 'lateral-raise', 'reverse-pec-deck')
and animation_path is null;

update public.exercise_catalog as overhead
set animation_path = dumbbell.animation_path
from public.exercise_catalog as dumbbell
where overhead.id = 'overhead-press'
and overhead.animation_path is null
and dumbbell.id = 'dumbbell-shoulder-press'
and dumbbell.animation_path is not null;

commit;
