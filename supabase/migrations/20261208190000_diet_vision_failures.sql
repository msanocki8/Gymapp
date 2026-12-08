create extension if not exists pg_cron;

create table public.diet_vision_failures (
  occurred_at timestamptz not null default now(),
  user_id uuid not null,
  code varchar(32) not null,
  http_status smallint not null,
  elapsed_ms integer not null,
  description_length smallint not null,
  image_length integer not null,
  image_type varchar(10),
  attempts text[] not null,
  deployment varchar(64)
);

alter table public.diet_vision_failures enable row level security;
revoke all on table public.diet_vision_failures from public, anon, authenticated;
grant select, insert, delete on table public.diet_vision_failures to service_role;
create index diet_vision_failures_time_idx on public.diet_vision_failures (occurred_at);

select cron.schedule(
  'prune-diet-vision-failures',
  '17 3 * * *',
  $$delete from public.diet_vision_failures where occurred_at < now() - interval '14 days'$$
);
