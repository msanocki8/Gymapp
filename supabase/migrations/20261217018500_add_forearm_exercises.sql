insert into public.exercise_catalog (
  id, name, category, equipment, level, image_ref, description, steps, primary_muscles, secondary_muscles
) values
  (
    'wrist-curl', 'Uginanie nadgarstków podchwytem', 'Ramiona', 'Sztanga lub hantle · ławka', 'Początkujący', '',
    'Zgięcie nadgarstków z podpartymi przedramionami rozwija zginacze przedramion.',
    array['Usiądź, oprzyj przedramiona na udach lub ławce i chwyć ciężar dłońmi do góry.', 'Zegnij nadgarstki, unosząc ciężar bez odrywania przedramion od podparcia.', 'Powoli opuść ciężar do pozycji wyjściowej.'],
    array['Zginacze przedramion'], '{}'::text[]
  ),
  (
    'reverse-wrist-curl', 'Odwrotne uginanie nadgarstków nachwytem', 'Ramiona', 'Sztanga lub hantle · ławka', 'Początkujący', '',
    'Wyprost nadgarstków z podpartymi przedramionami angażuje ich prostowniki.',
    array['Oprzyj przedramiona na ławce, wysuń dłonie poza krawędź i chwyć ciężar nachwytem.', 'Unieś grzbiety dłoni, utrzymując przedramiona na podparciu.', 'Opuść ciężar powoli do pozycji wyjściowej.'],
    array['Prostowniki przedramion'], '{}'::text[]
  ),
  (
    'ez-bar-reverse-curl', 'Uginanie ramion nachwytem ze sztangą łamaną', 'Ramiona', 'Sztanga łamana', 'Początkujący', '',
    'Uginanie łokci nachwytem mocno angażuje mięsień ramienno-promieniowy.',
    array['Stań stabilnie i chwyć gryf łamany nachwytem mniej więcej na szerokość barków.', 'Ugnij łokcie, trzymając je przy tułowiu i utrzymując proste nadgarstki.', 'Opuść gryf pod kontrolą, bez kołysania tułowiem.'],
    array['Mięsień ramienno-promieniowy'], array['Biceps', 'Mięsień ramienny']
  ),
  (
    'dumbbell-farmers-walk', 'Spacer farmera z hantlami', 'Ramiona', 'Hantle', 'Początkujący', '',
    'Marsz z hantlami po bokach rozwija chwyt i wymaga stabilizacji tułowia.',
    array['Podnieś dwa hantle i trzymaj je po bokach, z wyprostowanymi ramionami.', 'Idź równym, kontrolowanym krokiem. Utrzymuj tułów pionowo i nie pozwalaj hantlom się kołysać.', 'Po przejściu odcinka odłóż oba hantle pod kontrolą.'],
    array['Mięśnie przedramion'], array['Górna część czworobocznych', 'Mięśnie brzucha']
  ),
  (
    'wrist-roller', 'Zwijanie linki na wałku', 'Ramiona', 'Wałek z linką i obciążeniem', 'Początkujący', '',
    'Nawijanie i rozwijanie linki pod obciążeniem angażuje zginacze i prostowniki przedramion.',
    array['Chwyć wałek oburącz i pozwól obciążeniu swobodnie zwisać na lince.', 'Obracaj wałek naprzemiennie obiema dłońmi, aż ciężar się uniesie.', 'Odwiń linkę pod kontrolą, aż ciężar wróci na dół.'],
    array['Zginacze przedramion', 'Prostowniki przedramion'], '{}'::text[]
  ),
  (
    'dead-hang', 'Zwis na drążku', 'Ramiona', 'Masa ciała · drążek', 'Początkujący', '',
    'Zwis na prostych ramionach rozwija wytrzymałość chwytu i przedramion.',
    array['Chwyć drążek nachwytem mniej więcej na szerokość barków.', 'Oderwij stopy od podłoża i utrzymaj zwis na prostych ramionach bez kołysania.', 'Zakończ zwis, stawiając stopy na podłożu lub podeście.'],
    array['Mięśnie przedramion'], '{}'::text[]
  ),
  (
    'plate-pinch', 'Ściskanie talerzy', 'Ramiona', 'Talerze obciążeniowe', 'Początkujący', '',
    'Utrzymanie talerza za jego płaskie powierzchnie rozwija chwyt szczypcowy.',
    array['Chwyć górną krawędź talerza tak, aby kciuk i pozostałe palce znalazły się po przeciwnych stronach.', 'Trzymaj talerz pionowo przy boku z prostym nadgarstkiem.', 'Po zakończeniu odłóż talerz pod kontrolą. Powtórz drugą ręką lub ćwicz oburącz.'],
    array['Mięśnie przedramion'], '{}'::text[]
  )
on conflict (id) do nothing;
