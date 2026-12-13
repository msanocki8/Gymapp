begin;

insert into public.exercise_catalog (
  id, name, category, equipment, level, image_ref, description, steps, primary_muscles, secondary_muscles
) values (
  'iso-lateral-row', 'Wiosłowanie na maszynie ISO-Lateral', 'Plecy',
  'Maszyna ISO-Lateral', 'Początkujący', 'seated-cable-row.png',
  'Wiosłowanie w siadzie na maszynie z niezależnymi ramionami.',
  array['Ustaw siedzisko i oprzyj klatkę o podparcie.', 'Przyciągnij uchwyty w stronę tułowia, prowadząc łokcie do tyłu.', 'Powoli wyprostuj ramiona.'],
  array['Najszersze grzbietu', 'Środek pleców'],
  array['Biceps', 'Tylny akton barków']
)
on conflict (id) do nothing;

update public.exercise_catalog
set animation_path = 'v2/' || id || '.gif'
where id in (
  'bench-press', 'flat-dumbbell-press', 'incline-dumbbell-press',
  'lat-pulldown', 'seated-cable-row', 'pec-deck-fly',
  'incline-smith-press', 'iso-lateral-row'
);

commit;
