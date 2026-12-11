-- Performance & Longevity 50+ — esquema inicial do MVP
-- Todas as tabelas com user_id têm RLS: cada usuário só lê e escreve as próprias linhas.
-- Catálogos (exercises, foods) são de leitura para usuários autenticados e escrita só administrativa (service role).

create extension if not exists pgcrypto;

-- =========================================================
-- Tipos
-- =========================================================
create type public.consent_purpose as enum ('health_data', 'ai_processing', 'photos');
create type public.clearance_status as enum ('cleared', 'pending_medical', 'cleared_by_professional');
create type public.plan_status as enum ('proposed', 'active', 'archived', 'rejected');
create type public.day_color as enum ('green', 'yellow', 'red');
create type public.load_type as enum ('barbell_total', 'per_dumbbell', 'per_side', 'machine_stack', 'bodyweight', 'band');
create type public.set_type as enum ('warmup', 'working');
create type public.pain_timing as enum ('during', 'right_after', 'next_24h');
create type public.weekly_decision as enum ('maintain', 'progress', 'adjust', 'reduce', 'suspend_exercise', 'refer');

-- =========================================================
-- Função utilitária de updated_at
-- =========================================================
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- =========================================================
-- Perfil e consentimentos
-- =========================================================
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  birth_date date,
  sex text check (sex in ('male', 'female')),
  height_cm numeric(5,1) check (height_cm between 100 and 250),
  activity_level text check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

create table public.user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose public.consent_purpose not null,
  term_version text not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index on public.user_consents (user_id, purpose);

-- Cria o perfil automaticamente ao cadastrar
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- =========================================================
-- Anamnese e triagem
-- =========================================================
create table public.anamnesis_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  form_version text not null default 'v1',
  answers jsonb not null default '{}'::jsonb,       -- { "A": {...}, "B": {...}, ... "K": {...} }
  block_status jsonb not null default '{}'::jsonb,  -- { "A": "done" | "partial" }
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.anamnesis_sessions (user_id, created_at desc);
create trigger anamnesis_touch before update on public.anamnesis_sessions for each row execute function public.touch_updated_at();

create table public.screening_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  instrument text not null default 'PAR-Q+ (perguntas gerais)',
  answers jsonb not null,
  any_yes boolean not null,
  clearance public.clearance_status not null,
  professional_name text,
  professional_registry text,
  valid_until date,
  created_at timestamptz not null default now(),
  -- Qualquer "sim" no PAR-Q+ impede a liberação automática; só um profissional identificado libera.
  check (not (any_yes and clearance = 'cleared')),
  check (clearance <> 'cleared_by_professional' or (professional_name is not null and professional_registry is not null))
);
create index on public.screening_results (user_id, created_at desc);

create table public.medical_conditions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code text not null,      -- chave do catálogo em src/domain/conditions.ts
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.medical_conditions (user_id);

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  dose text,
  frequency text,
  reason text,
  side_effects text,
  affects_heart_rate boolean not null default false,
  hypoglycemia_risk boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.medications (user_id);

create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  measured_at date not null default current_date,
  weight_kg numeric(5,1) check (weight_kg between 25 and 350),
  waist_cm numeric(5,1),
  abdomen_cm numeric(5,1),
  hip_cm numeric(5,1),
  chest_cm numeric(5,1),
  arm_cm numeric(5,1),
  thigh_cm numeric(5,1),
  calf_cm numeric(5,1),
  body_fat_pct numeric(4,1),
  lean_mass_kg numeric(5,1),
  method text,
  created_at timestamptz not null default now()
);
create index on public.body_measurements (user_id, measured_at desc);

create table public.fitness_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  description text not null,
  metric text,
  target_value numeric,
  target_date date,
  achieved_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.user_equipment (
  user_id uuid primary key references auth.users (id) on delete cascade,
  location text check (location in ('gym', 'home', 'both')),
  equipment text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.training_availability (
  user_id uuid primary key references auth.users (id) on delete cascade,
  weekdays int[] not null default '{}',  -- 0=domingo … 6=sábado
  minutes_per_session int check (minutes_per_session between 15 and 180),
  preferred_time text,
  updated_at timestamptz not null default now()
);

-- =========================================================
-- Catálogo de exercícios
-- =========================================================
create table public.exercises (
  slug text primary key,
  name_pt text not null,
  name_en text not null,
  primary_muscle text not null,
  secondary_muscles text[] not null default '{}',
  equipment text[] not null default '{}',
  load_type public.load_type not null,
  contraindication_tags text[] not null default '{}',
  substitutes text[] not null default '{}',
  execution text,
  breathing text,
  common_errors text,
  demo_url text,
  created_at timestamptz not null default now()
);

-- =========================================================
-- Programas de treino (versionados)
-- =========================================================
create table public.training_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  version int not null,
  status public.plan_status not null default 'proposed',
  previous_id uuid references public.training_programs (id) on delete set null,
  title text not null,
  phase text,
  content jsonb not null,      -- proposta validada pelo schema Zod
  rationale text,
  evidence jsonb not null default '[]'::jsonb,
  expected_impact text,
  cautions text,
  model text,
  prompt_version text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, version)
);
create unique index one_active_program on public.training_programs (user_id) where status = 'active';

create table public.workout_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid not null references public.training_programs (id) on delete cascade,
  day_index int not null,
  name text not null,
  weekday int,
  unique (program_id, day_index)
);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_day_id uuid not null references public.workout_days (id) on delete cascade,
  position int not null,
  exercise_slug text not null references public.exercises (slug),
  warmup_sets int not null default 0 check (warmup_sets between 0 and 5),
  working_sets int not null check (working_sets between 1 and 8),
  rep_min int not null check (rep_min between 1 and 40),
  rep_max int not null check (rep_max between 1 and 40),
  target_rir int check (target_rir between 0 and 5),
  target_rpe numeric(3,1),
  planned_load_kg numeric(6,2),         -- nulo quando não há dados: sessão de calibração
  load_type public.load_type not null,
  needs_calibration boolean not null default false,
  rest_seconds int not null check (rest_seconds between 15 and 600),
  cadence text,
  notes text,
  check (rep_max >= rep_min)
);

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_day_id uuid references public.workout_days (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  day_color public.day_color,
  energy int check (energy between 0 and 10),
  notes text
);
create index on public.workout_sessions (user_id, started_at desc);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  workout_exercise_id uuid references public.workout_exercises (id) on delete set null,
  exercise_slug text not null references public.exercises (slug),
  set_index int not null,
  set_type public.set_type not null default 'working',
  load_kg numeric(6,2) not null check (load_kg >= 0 and load_kg <= 1000),
  load_type public.load_type not null,
  reps int not null check (reps between 0 and 100),
  rir int check (rir between 0 and 10),
  rpe numeric(3,1) check (rpe between 1 and 10),
  pain int check (pain between 0 and 10),
  created_at timestamptz not null default now()
);
create index on public.workout_sets (user_id, exercise_slug, created_at desc);

create table public.exercise_restrictions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_slug text not null references public.exercises (slug),
  reason text not null,
  review_on date,
  created_at timestamptz not null default now(),
  lifted_at timestamptz
);

-- =========================================================
-- Dor, check-ins e segurança
-- =========================================================
create table public.pain_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  region text not null,
  intensity int not null check (intensity between 0 and 10),
  timing public.pain_timing,
  exercise_slug text references public.exercises (slug),
  notes text,
  logged_at timestamptz not null default now()
);

create table public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  checkin_date date not null default current_date,
  sleep_hours numeric(3,1) check (sleep_hours between 0 and 24),
  sleep_quality int check (sleep_quality between 0 and 10),
  fatigue int check (fatigue between 0 and 10),
  stress int check (stress between 0 and 10),
  soreness int check (soreness between 0 and 10),
  pain_max int check (pain_max between 0 and 10),
  red_flags text[] not null default '{}',
  color public.day_color not null,
  reasons text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, checkin_date)
);

create table public.weekly_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null,
  metrics jsonb not null,
  decision public.weekly_decision,
  rationale text,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create table public.safety_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('checkin', 'chat', 'workout_set', 'screening', 'proposal')),
  flags text[] not null,
  action text not null,
  created_at timestamptz not null default now()
);
create index on public.safety_events (user_id, created_at desc);

-- =========================================================
-- Nutrição
-- =========================================================
create table public.foods (
  id text primary key,
  name text not null,
  source text not null,                -- ex.: 'TACO 4ª ed.'
  state text not null check (state in ('cru', 'cozido', 'grelhado', 'assado', 'pronto')),
  kcal numeric(6,1) not null,          -- por 100 g
  protein_g numeric(5,1) not null,
  carb_g numeric(5,1) not null,
  fat_g numeric(5,1) not null,
  fiber_g numeric(5,1),
  household_measure text,
  household_grams numeric(6,1),
  food_group text not null,
  allergens text[] not null default '{}',
  verified_at date                     -- nulo = valor ainda não conferido contra a tabela oficial
);

create table public.nutrition_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  version int not null,
  status public.plan_status not null default 'proposed',
  previous_id uuid references public.nutrition_plans (id) on delete set null,
  targets jsonb not null,              -- calculado em código
  menu jsonb not null,                 -- cardápio validado com kcal/macros recalculados em código
  shopping_list jsonb not null default '[]'::jsonb,
  risk_flags text[] not null default '{}',
  requires_validation boolean not null default false,
  educational_ack_at timestamptz,
  validated_by_name text,
  validated_by_crn text,
  validated_at date,
  rationale text,
  model text,
  prompt_version text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, version),
  check (validated_by_crn is null or validated_by_crn ~ '^CRN-?[0-9]{1,2}[ /-]*[0-9]{3,6}(/[A-Z]{1,2})?$')
);
create unique index one_active_nutrition on public.nutrition_plans (user_id) where status = 'active';

create table public.food_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  logged_on date not null default current_date,
  meal text not null,
  food_id text references public.foods (id),
  grams numeric(6,1) not null check (grams > 0 and grams <= 3000),
  created_at timestamptz not null default now()
);

create table public.hydration_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  logged_on date not null default current_date,
  ml int not null check (ml > 0 and ml <= 5000),
  created_at timestamptz not null default now()
);

-- =========================================================
-- Agente: conversas, uso, resumo e auditoria
-- =========================================================
create table public.agent_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text,
  created_at timestamptz not null default now()
);

create table public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null references public.agent_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  safety_override boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.agent_messages (conversation_id, created_at);

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  route text not null,
  provider text not null,
  model text not null,
  input_tokens int,
  output_tokens int,
  duration_ms int,
  ok boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.ai_usage (user_id, created_at desc);

create table public.user_context_summary (
  user_id uuid primary key references auth.users (id) on delete cascade,
  summary jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  actor text not null check (actor in ('user', 'agent', 'system')),
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (user_id, created_at desc);

-- =========================================================
-- RLS
-- =========================================================
do $$
declare t text;
begin
  foreach t in array array[
    'user_consents','anamnesis_sessions','screening_results','medical_conditions','medications',
    'body_measurements','fitness_goals','user_equipment','training_availability','training_programs',
    'workout_days','workout_exercises','workout_sessions','workout_sets','exercise_restrictions',
    'pain_logs','daily_checkins','weekly_checkins','safety_events','nutrition_plans','food_logs',
    'hydration_logs','agent_conversations','agent_messages','ai_usage','user_context_summary','audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Registros que não podem ser apagados nem alterados pelo próprio usuário (trilha de auditoria e segurança).
drop policy "own rows update" on public.audit_log;
drop policy "own rows delete" on public.audit_log;
drop policy "own rows update" on public.safety_events;
drop policy "own rows delete" on public.safety_events;
drop policy "own rows update" on public.ai_usage;
drop policy "own rows delete" on public.ai_usage;
-- A liberação médica não é alterada pelo cliente depois de gravada: só um novo registro.
drop policy "own rows update" on public.screening_results;

alter table public.profiles enable row level security;
create policy "own profile select" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "own profile update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

alter table public.exercises enable row level security;
create policy "catalog read" on public.exercises for select to authenticated using (true);
alter table public.foods enable row level security;
create policy "catalog read" on public.foods for select to authenticated using (true);

-- Aprovação de programa: o status só vira 'active' por esta função, chamada pela tela (ação do usuário),
-- que arquiva a versão anterior na mesma transação.
create or replace function public.approve_training_program(p_program_id uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not authenticated'; end if;
  if not exists (select 1 from training_programs where id = p_program_id and user_id = v_user and status = 'proposed') then
    raise exception 'program not found or not pending';
  end if;
  update training_programs set status = 'archived' where user_id = v_user and status = 'active';
  update training_programs set status = 'active', approved_at = now() where id = p_program_id;
  insert into audit_log (user_id, actor, action, entity, entity_id) values (v_user, 'user', 'approve', 'training_program', p_program_id::text);
end $$;

create or replace function public.approve_nutrition_plan(p_plan_id uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not authenticated'; end if;
  if not exists (select 1 from nutrition_plans where id = p_plan_id and user_id = v_user and status = 'proposed' and educational_ack_at is not null) then
    raise exception 'plan not found, not pending or educational notice not accepted';
  end if;
  update nutrition_plans set status = 'archived' where user_id = v_user and status = 'active';
  update nutrition_plans set status = 'active', approved_at = now() where id = p_plan_id;
  insert into audit_log (user_id, actor, action, entity, entity_id) values (v_user, 'user', 'approve', 'nutrition_plan', p_plan_id::text);
end $$;
