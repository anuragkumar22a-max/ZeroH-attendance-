-- ZeroH Attendance: run this entire file in Supabase SQL Editor.
-- Roles are restricted to admin, manager and employee.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'New Employee',
  email text,
  employee_code text unique,
  department text,
  designation text,
  role text not null default 'employee' check (role in ('admin','manager','employee')),
  manager_id uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null default current_date,
  check_in timestamptz not null default now(),
  check_out timestamptz,
  check_in_lat double precision not null,
  check_in_lng double precision not null,
  check_in_accuracy integer,
  check_out_lat double precision,
  check_out_lng double precision,
  check_out_accuracy integer,
  created_at timestamptz not null default now(),
  constraint valid_checkout check (check_out is null or check_out >= check_in),
  constraint valid_checkin_lat check (check_in_lat between -90 and 90),
  constraint valid_checkin_lng check (check_in_lng between -180 and 180)
);

create unique index if not exists one_open_attendance_per_user
on public.attendance(user_id) where check_out is null;
create index if not exists attendance_work_date_idx on public.attendance(work_date);
create index if not exists attendance_user_date_idx on public.attendance(user_id, work_date);

-- New auth users become employees by default. Admin changes roles after verifying the account.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name','New Employee'), new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.current_role()
returns text language sql stable security definer set search_path=public
as $$ select role from public.profiles where id=auth.uid(); $$;

create or replace function public.is_team_member(target uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=target and manager_id=auth.uid()); $$;

alter table public.profiles enable row level security;
alter table public.attendance enable row level security;

drop policy if exists "profile self or admin or manager team read" on public.profiles;
create policy "profile self or admin or manager team read" on public.profiles
for select to authenticated
using (
  id=auth.uid()
  or public.current_role()='admin'
  or (public.current_role()='manager' and manager_id=auth.uid())
);

drop policy if exists "admin update profiles" on public.profiles;
create policy "admin update profiles" on public.profiles
for update to authenticated
using (public.current_role()='admin')
with check (public.current_role()='admin');

drop policy if exists "attendance read own admin or manager team" on public.attendance;
create policy "attendance read own admin or manager team" on public.attendance
for select to authenticated
using (
  user_id=auth.uid()
  or public.current_role()='admin'
  or (public.current_role()='manager' and public.is_team_member(user_id))
);

drop policy if exists "employee check in own" on public.attendance;
create policy "employee check in own" on public.attendance
for insert to authenticated
with check (
  user_id=auth.uid()
  and check_out is null
  and public.current_role() in ('employee','manager','admin')
);

drop policy if exists "employee check out own open record" on public.attendance;
create policy "employee check out own open record" on public.attendance
for update to authenticated
using (user_id=auth.uid() and check_out is null)
with check (
  user_id=auth.uid()
  and check_out is not null
  and check_out >= check_in
);

-- IMPORTANT: do not expose the Supabase service-role key in the browser.
-- Create auth accounts via Supabase Dashboard > Authentication > Users.
-- The trigger creates an employee profile; promote selected users via SQL:
-- update public.profiles set role='admin', full_name='Your Name' where email='admin@yourdomain.com';
-- update public.profiles set role='manager', manager_id='ADMIN-OR-MANAGER-UUID' where email='manager@yourdomain.com';
-- Set employee details:
-- update public.profiles set employee_code='ZH001', department='Operations', designation='Technician'
-- where email='employee@yourdomain.com';
