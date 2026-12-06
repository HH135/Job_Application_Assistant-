create schema if not exists career_private;
revoke all on schema career_private from public, anon, authenticated;

create table career_private.owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete cascade
);
alter table career_private.owner enable row level security;
revoke all on career_private.owner from public, anon, authenticated;

create function career_private.is_owner()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from career_private.owner
    where user_id = (select auth.uid())
  );
$$;
revoke all on function career_private.is_owner() from public, anon, authenticated;
grant execute on function career_private.is_owner() to authenticated;

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company text not null check (char_length(btrim(company)) between 1 and 150),
  role text not null check (char_length(btrim(role)) between 1 and 150),
  posting_title text not null default '' check (char_length(posting_title) <= 200),
  source text not null default '' check (char_length(source) <= 100),
  posting_url text not null default '' check (char_length(posting_url) <= 2048),
  materials_url text not null default '' check (char_length(materials_url) <= 2048),
  applied_on date,
  stage text not null default '서류' check (stage in ('헤드헌터에 서류 제출', '기업 접수 확인', '서류', '면접', '최종')),
  stage_result text not null default '미정' check (stage_result in ('미정', '대기', '통과', '탈락')),
  status text not null default '진행 중' check (status in ('진행 중', '결과 대기', '서류 탈락', '탈락', '최종 합격', '입사 고사', '지원 철회')),
  notes text not null default '' check (char_length(notes) <= 5000),
  created_at timestamptz not null default now()
);

alter table public.applications enable row level security;
revoke all on public.applications from public, anon, authenticated;
grant select, insert, update, delete on public.applications to authenticated;
create index applications_owner_created_idx on public.applications (owner_id, created_at desc);

create policy applications_owner_only on public.applications
for all to authenticated
using (owner_id = (select auth.uid()) and (select career_private.is_owner()))
with check (owner_id = (select auth.uid()) and (select career_private.is_owner()));

create function public.is_tracker_owner()
returns boolean
language sql stable
set search_path = ''
as $$
  select career_private.is_owner();
$$;
grant usage on schema career_private to authenticated;
revoke all on function public.is_tracker_owner() from public, anon, authenticated;
grant execute on function public.is_tracker_owner() to authenticated;
