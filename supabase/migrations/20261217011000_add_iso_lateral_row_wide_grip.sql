insert into public.exercise_catalog (
  id, name, category, equipment, level, image_ref, description, steps, primary_muscles, secondary_muscles
) values (
  'iso-lateral-row-wide-grip',
  'Wiosłowanie na maszynie ISO-Lateral szerokim chwytem',
  'Plecy',
  'Maszyna ISO-Lateral',
  'Początkujący',
  '',
  'Szeroki chwyt i prowadzenie łokci na boki zwiększają udział górnej części pleców i tylnych aktonów barków.',
  array[
    'Ustaw siedzisko, oprzyj klatkę o poduszkę i chwyć zewnętrzne uchwyty.',
    'Przyciągnij uchwyty w stronę klatki, prowadząc łokcie na boki i do tyłu. Utrzymuj klatkę na podparciu.',
    'Powoli wyprostuj ramiona i pozwól łopatkom przesunąć się do przodu.'
  ],
  array['Równoległoboczne', 'Środkowa część czworobocznych', 'Tylny akton barków'],
  array['Najszersze grzbietu', 'Biceps', 'Mięśnie przedramion']
)
on conflict (id) do nothing;
