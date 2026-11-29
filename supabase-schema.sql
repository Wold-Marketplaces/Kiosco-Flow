-- ============================================================
-- KioscoFlow - Esquema Supabase
-- Ejecutar en: Supabase Dashboard > SQL Editor > New query
-- ============================================================

-- 1) Tabla de perfiles (1 fila por usuario)
create table if not exists public.profiles (
    id                     uuid primary key references auth.users(id) on delete cascade,
    kiosk_name             text,
    plan                   text not null default 'trial',   -- trial | active | expired
    trial_ends_at          timestamptz,
    subscription_ends_at   timestamptz,
    whatsapp_contact       text,                            -- opcional, para que te contacten
    created_at             timestamptz not null default now(),
    updated_at             timestamptz not null default now()
);

-- 2) Trigger: crear perfil automáticamente al registrarse un usuario
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
    insert into public.profiles (id, trial_ends_at)
    values (new.id, now() + interval '14 days')
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- 3) Actualizar updated_at automáticamente
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch
    before update on public.profiles
    for each row execute function public.touch_updated_at();

-- 4) Row Level Security: cada usuario solo ve/edita su propio perfil
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
    on public.profiles for select
    using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
    on public.profiles for insert
    with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
    on public.profiles for update
    using (auth.uid() = id)
    with check (auth.uid() = id);

-- ============================================================
-- NOTA PARA EL ADMIN (vos):
-- Para activar manualmente la suscripción de un kiosquero,
-- andá a Table Editor > profiles, buscá su fila y poné:
--   plan = 'active'
--   subscription_ends_at = fecha de fin (ej: 2026-12-31)
-- Cuando venza, la app lo bloqueará sola.
-- ============================================================
