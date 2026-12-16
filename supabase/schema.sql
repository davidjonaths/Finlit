-- Jalankan sekali pada project Supabase BARU melalui SQL Editor.
-- Tidak ada penghapusan tabel atau data lama.
begin;

create schema if not exists finlit_private;
revoke all on schema finlit_private from public, anon, authenticated;
grant usage on schema finlit_private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 50),
  created_at timestamptz not null default now()
);
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  type text not null check (type in ('INCOME','EXPENSE')),
  category text not null,
  description text not null check (char_length(btrim(description)) between 1 and 100),
  amount numeric(15,0) not null check (amount > 0),
  date date not null,
  notes text not null default '' check (char_length(notes) <= 200),
  created_at timestamptz not null default now(),
  check ((type = 'INCOME' and category in ('Gaji','Freelance','Investasi','Lainnya'))
      or (type = 'EXPENSE' and category in ('Makan & Minum','Transport','Pendidikan','Hiburan','Kesehatan','Belanja','Lainnya')))
);
create table public.saving_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  target numeric(15,0) not null check (target > 0),
  current numeric(15,0) not null default 0 check (current >= 0),
  deadline date not null,
  created_at timestamptz not null default now()
);
create index transactions_user_idx on public.transactions(user_id);
create index savings_user_idx on public.saving_goals(user_id);

alter table public.profiles enable row level security;
alter table public.transactions enable row level security;
alter table public.saving_goals enable row level security;
revoke all on public.profiles, public.transactions, public.saving_goals from public, anon, authenticated;
grant select, insert on public.profiles to authenticated;
grant update(name) on public.profiles to authenticated;
grant select, insert, delete on public.transactions to authenticated;
grant select, insert, delete on public.saving_goals to authenticated;
grant update(current) on public.saving_goals to authenticated;

create policy "profile_read_own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profile_insert_own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profile_update_own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "transaction_read_own" on public.transactions for select to authenticated using ((select auth.uid()) = user_id);
create policy "transaction_insert_own" on public.transactions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "transaction_delete_own" on public.transactions for delete to authenticated using ((select auth.uid()) = user_id);
create policy "goal_read_own" on public.saving_goals for select to authenticated using ((select auth.uid()) = user_id);
create policy "goal_insert_own" on public.saving_goals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "goal_update_own" on public.saving_goals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "goal_delete_own" on public.saving_goals for delete to authenticated using ((select auth.uid()) = user_id);

-- Hapus data finansial secara atomik; tetap tunduk pada RLS.
create function public.finlit_clear_data()
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Login diperlukan'; end if;
  delete from public.transactions where user_id = auth.uid();
  delete from public.saving_goals where user_id = auth.uid();
end;
$$;
revoke all on function public.finlit_clear_data() from public, anon, authenticated;
grant execute on function public.finlit_clear_data() to authenticated;

-- Fungsi internal berhak menghapus akun Auth, hanya akun pemanggil sendiri.
-- Jangan tambahkan finlit_private ke Exposed schemas.
create function finlit_private.delete_own_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Login diperlukan'; end if;
  if not exists (
    select 1 from auth.sessions
    where id::text = auth.jwt()->>'session_id' and user_id = uid
  ) then raise exception 'Sesi tidak aktif. Silakan login kembali'; end if;
  delete from auth.users where id = uid;
  if not found then raise exception 'Akun tidak ditemukan'; end if;
end;
$$;
revoke all on function finlit_private.delete_own_account() from public, anon, authenticated;
grant execute on function finlit_private.delete_own_account() to authenticated;

-- Fasad RPC publik adalah security invoker, fungsi istimewa di skema privat.
create function public.finlit_delete_account()
returns void language sql security invoker set search_path = '' as $$
  select finlit_private.delete_own_account();
$$;
revoke all on function public.finlit_delete_account() from public, anon, authenticated;
grant execute on function public.finlit_delete_account() to authenticated;

commit;
