-- Execute no SQL Editor do Supabase.
create table if not exists public.media_catalog (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('movie','series')),
  external_key text not null,
  title text not null,
  description text not null default '',
  year text not null default '',
  category text not null default '',
  poster text not null default '',
  backdrop text not null default '',
  video_url text not null default '',
  duration text not null default '',
  featured boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(type, external_key)
);

create table if not exists public.tiaflix_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.media_catalog enable row level security;
alter table public.tiaflix_admins enable row level security;

create or replace function public.tiaflix_is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists(select 1 from public.tiaflix_admins where user_id = auth.uid());
$$;

revoke all on function public.tiaflix_is_admin() from public;
grant execute on function public.tiaflix_is_admin() to authenticated;

-- Leitura pública para o site. Escrita somente por administradores.
create policy "Public can read catalog"
on public.media_catalog for select
to anon, authenticated
using (true);

create policy "Admins can insert catalog"
on public.media_catalog for insert
to authenticated
with check (public.tiaflix_is_admin());

create policy "Admins can update catalog"
on public.media_catalog for update
to authenticated
using (public.tiaflix_is_admin())
with check (public.tiaflix_is_admin());

create policy "Admins can delete catalog"
on public.media_catalog for delete
to authenticated
using (public.tiaflix_is_admin());

-- O usuário autenticado não pode se promover a administrador.
-- Após criar o usuário em Authentication > Users, copie o UUID dele
-- e execute: insert into public.tiaflix_admins(user_id) values ('UUID-DO-USUARIO');
