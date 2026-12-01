alter table public.diet_profiles
  add column if not exists weight_change_rate_kg_per_week numeric(3, 2)
  check (weight_change_rate_kg_per_week in (0.25, 0.50, 1.00));

alter table public.diet_profiles
  add column if not exists estimated_goal_weeks numeric(8, 2)
  check (estimated_goal_weeks is null or estimated_goal_weeks >= 0);

alter table public.diet_profiles
  add column if not exists estimated_goal_date date;
