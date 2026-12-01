-- Dieta: waga docelowa i tempo zmiany wagi (kg/tydz.). Bezpieczne do ponownego uruchomienia.
alter table public.diet_profiles
  add column if not exists target_weight_kg numeric(5, 1) check (target_weight_kg between 30 and 300);

alter table public.diet_profiles
  add column if not exists weekly_pace_kg numeric(3, 2) check (weekly_pace_kg between 0.05 and 1.5);
