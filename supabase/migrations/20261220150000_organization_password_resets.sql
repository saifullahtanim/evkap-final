create table public.organization_password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  email text not null,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'APPROVED', 'REJECTED', 'COMPLETED')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz
);

create index organization_password_reset_requests_status_requested_at_idx
  on public.organization_password_reset_requests (status, requested_at desc);

alter table public.organization_password_reset_requests enable row level security;
