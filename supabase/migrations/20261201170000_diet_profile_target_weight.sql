alter table public.diet_profiles
  add column if not exists target_weight_kg numeric(5, 1)
  check (target_weight_kg between 30 and 300);
