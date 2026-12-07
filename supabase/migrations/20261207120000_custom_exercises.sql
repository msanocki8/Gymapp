-- Własne ćwiczenia użytkownika (kreator „Stwórz własne ćwiczenie”).
-- Mięśnie zapisujemy jako identyfikatory z src/lib/muscle-volume.ts (MuscleId), żeby mapa mięśni
-- i statystyki liczyły je dokładnie tak jak ćwiczenia z biblioteki.

create table if not exists public.custom_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  tracking_type text not null default 'weight' check (tracking_type in ('weight', 'bodyweight', 'time')),
  primary_muscles text[] not null check (cardinality(primary_muscles) >= 1),
  secondary_muscles text[] not null default '{}',
  is_custom boolean not null default true check (is_custom),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_exercises_known_muscles check (
    primary_muscles <@ array[
      'chest', 'upperChest', 'lats', 'upperBack', 'traps', 'lowerBack', 'frontDelts', 'lateralDelts', 'rearDelts',
      'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'abs', 'obliques'
    ]::text[]
    and secondary_muscles <@ array[
      'chest', 'upperChest', 'lats', 'upperBack', 'traps', 'lowerBack', 'frontDelts', 'lateralDelts', 'rearDelts',
      'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'abs', 'obliques'
    ]::text[]
    and not (primary_muscles && secondary_muscles)
  )
);

-- Jedna nazwa na użytkownika (bez względu na wielkość liter i spacje na końcach).
create unique index if not exists custom_exercises_user_name_key
  on public.custom_exercises (user_id, lower(btrim(name)));

create index if not exists custom_exercises_user_created_idx
  on public.custom_exercises (user_id, created_at desc);

alter table public.custom_exercises enable row level security;

grant select, insert, update, delete on table public.custom_exercises to authenticated;

drop policy if exists "Users read own custom exercises" on public.custom_exercises;
create policy "Users read own custom exercises"
  on public.custom_exercises for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users insert own custom exercises" on public.custom_exercises;
create policy "Users insert own custom exercises"
  on public.custom_exercises for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own custom exercises" on public.custom_exercises;
create policy "Users update own custom exercises"
  on public.custom_exercises for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own custom exercises" on public.custom_exercises;
create policy "Users delete own custom exercises"
  on public.custom_exercises for delete
  to authenticated
  using (auth.uid() = user_id);
