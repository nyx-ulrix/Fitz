-- Read-only public demo account.
-- A user is the demo when auth.users.raw_app_meta_data->>'demo' = 'true'
-- (app_metadata can only be set with the service role, never by the user).
-- Nothing a demo visitor does may change the shared demo data, so writes are
-- refused here in the database, not only in the app.

create or replace function public.is_demo_user(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (u.raw_app_meta_data ->> 'demo')::boolean from auth.users u where u.id = uid),
    false
  );
$$;

revoke all on function public.is_demo_user(uuid) from public, anon;
grant execute on function public.is_demo_user(uuid) to authenticated, service_role;

-- 1. KV store: a trigger, so it also stops writes made with the service role
--    (the Edge Function writes through the service role, which bypasses RLS).
--    Keys: profile:<uid>, wardrobe:<uid>:<id>, outfit:<uid>:<id>,
--    cart:<uid>, jam-member:<uid>:<jamId>, jam:<jamId> (value.hostId / value.members[].userId).
create or replace function public.kv_key_belongs_to_demo(k text, v jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner uuid;
begin
  if k ~ '^(profile|wardrobe|outfit|cart|jam-member):[0-9a-f-]{36}' then
    owner := substring(k from '^[a-z-]+:([0-9a-f-]{36})')::uuid;
    return public.is_demo_user(owner);
  end if;
  if k like 'jam:%' and v is not null then
    if v ->> 'hostId' ~ '^[0-9a-f-]{36}$' and public.is_demo_user((v ->> 'hostId')::uuid) then
      return true;
    end if;
    return exists (
      select 1
      from jsonb_array_elements(coalesce(v -> 'members', '[]'::jsonb)) m
      where m ->> 'userId' ~ '^[0-9a-f-]{36}$'
        and public.is_demo_user((m ->> 'userId')::uuid)
    );
  end if;
  return false;
end;
$$;

create or replace function public.block_demo_kv_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op in ('UPDATE', 'DELETE') and public.kv_key_belongs_to_demo(old.key, old.value))
     or (tg_op in ('INSERT', 'UPDATE') and public.kv_key_belongs_to_demo(new.key, new.value)) then
    raise exception 'Demo account is read-only' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists block_demo_kv_writes on public.kv_store_09284421;
create trigger block_demo_kv_writes
  before insert or update or delete on public.kv_store_09284421
  for each row execute function public.block_demo_kv_writes();

-- 2. Storage: the demo user cannot add, change or remove files directly.
drop policy if exists "Demo account cannot write clothes" on storage.objects;
create policy "Demo account cannot write clothes"
  on storage.objects as restrictive
  for insert to authenticated
  with check (not public.is_demo_user(auth.uid()));

drop policy if exists "Demo account cannot update clothes" on storage.objects;
create policy "Demo account cannot update clothes"
  on storage.objects as restrictive
  for update to authenticated
  using (not public.is_demo_user(auth.uid()));

drop policy if exists "Demo account cannot delete clothes" on storage.objects;
create policy "Demo account cannot delete clothes"
  on storage.objects as restrictive
  for delete to authenticated
  using (not public.is_demo_user(auth.uid()));

-- 3. Auth: a visitor signed in as the demo cannot change its email, password,
--    phone or metadata (which would lock everyone else out). Sign-in
--    bookkeeping (last_sign_in_at, tokens) still updates.
--    To edit the demo yourself: alter table auth.users disable trigger protect_demo_account;
create or replace function public.protect_demo_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((old.raw_app_meta_data ->> 'demo')::boolean, false)
     and (new.encrypted_password is distinct from old.encrypted_password
       or new.email is distinct from old.email
       or new.phone is distinct from old.phone
       or new.raw_user_meta_data is distinct from old.raw_user_meta_data
       or coalesce((new.raw_app_meta_data ->> 'demo')::boolean, false) = false) then
    raise exception 'Demo account is read-only' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_demo_account on auth.users;
create trigger protect_demo_account
  before update on auth.users
  for each row execute function public.protect_demo_account();

-- Deleting the demo user is also refused.
create or replace function public.protect_demo_account_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((old.raw_app_meta_data ->> 'demo')::boolean, false) then
    raise exception 'Demo account is read-only' using errcode = '42501';
  end if;
  return old;
end;
$$;

drop trigger if exists protect_demo_account_delete on auth.users;
create trigger protect_demo_account_delete
  before delete on auth.users
  for each row execute function public.protect_demo_account_delete();
