insert into public.exercise_catalog (
  id, name, category, equipment, level, image_ref, description, steps,
  primary_muscles, secondary_muscles, animation_path
) values (
  'barbell-overhead-press', 'Wyciskanie żołnierskie (OHP)', 'Barki',
  'Sztanga · stojaki', 'Średni', '',
  'Wyciskanie sztangi stojąc nad głowę bez wybicia z nóg. Wzmacnia barki i tricepsy oraz wymaga stabilnego tułowia.',
  array[
    'Stań stabilnie i ustaw sztangę na wysokości obojczyków. Chwyć gryf nachwytem nieco szerzej niż barki.',
    'Napnij brzuch i pośladki. Wyciśnij sztangę pionowo, pozostawiając nogi nieruchomo. Cofnij lekko głowę, żeby zrobić miejsce na gryf.',
    'Gdy gryf minie czoło, ustaw głowę pod sztangą. Zakończ z gryfem nad środkiem stóp, a następnie opuść go pod kontrolą do obojczyków.'
  ],
  array['Przedni akton barków', 'Boczny akton barków'],
  array['Triceps', 'Mięśnie brzucha'],
  'v1/barbell-overhead-press.gif'
)
on conflict (id) do nothing;
