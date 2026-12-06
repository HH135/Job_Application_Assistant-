create table public.application_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  occurred_on date,
  stage text not null check (stage in ('헤드헌터에 서류 제출', '기업 접수 확인', '서류', '면접', '최종')),
  stage_result text not null check (stage_result in ('미정', '대기', '통과', '탈락')),
  notes text not null default '' check (char_length(notes) <= 5000),
  created_at timestamptz not null default now()
);

create index application_history_application_date_idx on public.application_history
  (application_id, occurred_on desc nulls last, created_at desc, id desc);

alter table public.application_history enable row level security;
revoke all on public.application_history from public, anon, authenticated;
grant select on public.application_history to authenticated;
grant insert (application_id, occurred_on, stage, stage_result, notes) on public.application_history to authenticated;
grant update (occurred_on, stage, stage_result, notes) on public.application_history to authenticated;

-- The parent lookup also runs under the applications owner policy.
create policy application_history_owner_only on public.application_history
for all to authenticated
using (exists (select 1 from public.applications where applications.id = application_history.application_id))
with check (exists (select 1 from public.applications where applications.id = application_history.application_id));
