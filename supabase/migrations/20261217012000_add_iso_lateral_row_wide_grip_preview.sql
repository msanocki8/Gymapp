update public.exercise_catalog
set animation_path = 'v1/iso-lateral-row-wide-grip.gif'
where id = 'iso-lateral-row-wide-grip'
  and animation_path is null;
