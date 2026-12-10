-- =====================================================================
-- LANILA ASET - Modul QR (migrasi ADITIF, aman dijalankan ulang)
-- Menambahkan identitas QR buram yang stabil, lookup aman, dan audit scan.
-- Data aset lama tidak diubah; satu QR dibuat untuk setiap aset yang ada.
-- =====================================================================

create extension if not exists "pgcrypto";

create table if not exists public.aset_qr_codes (
  id              bigint generated always as identity primary key,
  asset_id        uuid not null unique references public.aset_assets(id) on delete cascade,
  qr_token        text not null unique,
  status          text not null default 'active' check (status in ('active','revoked')),
  generated_at    timestamptz not null default now(),
  revoked_at      timestamptz,
  revoked_by      uuid references auth.users(id) on delete set null,
  regenerate_count integer not null default 0 check (regenerate_count >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create or replace function public.aset_make_qr_token()
returns text language sql volatile security definer set search_path = public as $$
  select 'LAQ-' || replace(replace(replace(encode(gen_random_bytes(32), 'base64'), '/', '_'), '+', '-'), '=', '')
$$;

create or replace function public.aset_set_qr_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_aset_qr_updated on public.aset_qr_codes;
create trigger trg_aset_qr_updated before update on public.aset_qr_codes
  for each row execute function public.aset_set_qr_updated_at();

-- Buat QR stabil untuk aset lama yang belum memilikinya.
insert into public.aset_qr_codes (asset_id, qr_token)
select a.id, public.aset_make_qr_token()
from public.aset_assets a
where not exists (select 1 from public.aset_qr_codes q where q.asset_id = a.id);

create or replace function public.aset_create_asset_qr()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.aset_qr_codes (asset_id, qr_token)
  values (new.id, public.aset_make_qr_token())
  on conflict (asset_id) do nothing;
  return null;
end $$;

drop trigger if exists trg_aset_assets_create_qr on public.aset_assets;
create trigger trg_aset_assets_create_qr after insert on public.aset_assets
  for each row execute function public.aset_create_asset_qr();

create table if not exists public.aset_qr_scans (
  id                bigint generated always as identity primary key,
  qr_code_id        bigint references public.aset_qr_codes(id) on delete set null,
  asset_id          uuid references public.aset_assets(id) on delete set null,
  user_id           uuid references auth.users(id) on delete set null,
  result            text not null check (result in ('success','invalid','revoked','unauthorized','not_found','error')),
  action_performed  text,
  scanned_at        timestamptz not null default now()
);

create index if not exists idx_aset_qr_scans_user on public.aset_qr_scans(user_id, scanned_at desc);
create index if not exists idx_aset_qr_scans_asset on public.aset_qr_scans(asset_id, scanned_at desc);

alter table public.aset_qr_codes enable row level security;
alter table public.aset_qr_scans enable row level security;

drop policy if exists "aset_qr_codes read" on public.aset_qr_codes;
create policy "aset_qr_codes read" on public.aset_qr_codes for select to authenticated
  using (exists (
    select 1 from public.aset_assets a
    where a.id = asset_id
      and public.aset_current_role() is not null
      and (a.visibility = 'shared' or a.owner_id = auth.uid())
  ));

drop policy if exists "aset_qr_scans read" on public.aset_qr_scans;
create policy "aset_qr_scans read" on public.aset_qr_scans for select to authenticated
  using (
    user_id = auth.uid()
    or (
      public.aset_current_role() in ('admin','staff')
      and (asset_id is null or exists (select 1 from public.aset_assets a where a.id = asset_id))
    )
  );

create or replace function public.aset_record_qr_scan(
  p_asset_id uuid default null,
  p_qr_code_id bigint default null,
  p_result text default 'error',
  p_action text default null
)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Autentikasi diperlukan'; end if;
  if p_result not in ('success','invalid','revoked','unauthorized','not_found','error') then
    raise exception 'Hasil scan tidak valid';
  end if;
  insert into public.aset_qr_scans (qr_code_id, asset_id, user_id, result, action_performed)
  values (p_qr_code_id, p_asset_id, auth.uid(), p_result, nullif(p_action,''));
end $$;

create or replace function public.aset_resolve_asset_code(p_asset_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_asset public.aset_assets%rowtype;
  v_role public.aset_user_role;
begin
  if auth.uid() is null then raise exception 'Autentikasi diperlukan'; end if;
  select role into v_role from public.aset_profiles where id = auth.uid() and is_active = true;
  if v_role is null then raise exception 'Akses ditolak'; end if;

  select * into v_asset
  from public.aset_assets
  where upper(asset_code) = upper(trim(p_asset_code))
  limit 1;

  if v_asset.id is null then
    perform public.aset_record_qr_scan(null, null, 'not_found', null);
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_asset.visibility = 'private' and v_asset.owner_id <> auth.uid() then
    perform public.aset_record_qr_scan(v_asset.id, null, 'unauthorized', null);
    return jsonb_build_object('ok', false, 'reason', 'unauthorized');
  end if;

  perform public.aset_record_qr_scan(
    v_asset.id,
    (select id from public.aset_qr_codes where asset_id = v_asset.id),
    'success',
    'manual_lookup'
  );
  return jsonb_build_object(
    'ok', true,
    'id', v_asset.id,
    'asset_code', v_asset.asset_code,
    'name', v_asset.name,
    'condition', v_asset.condition,
    'status', v_asset.status,
    'category', (select name from public.aset_categories where id = v_asset.category_id),
    'location', (select name from public.aset_locations where id = v_asset.location_id)
  );
end $$;

create or replace function public.aset_resolve_qr(p_qr_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_token text;
  v_qr public.aset_qr_codes%rowtype;
  v_asset public.aset_assets%rowtype;
  v_role public.aset_user_role;
begin
  if auth.uid() is null then raise exception 'Autentikasi diperlukan'; end if;
  select role into v_role from public.aset_profiles where id = auth.uid() and is_active = true;
  if v_role is null then raise exception 'Akses ditolak'; end if;

  v_token := trim(p_qr_token);
  if v_token = '' or char_length(v_token) > 128 then
    perform public.aset_record_qr_scan(null, null, 'invalid', null);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select * into v_qr from public.aset_qr_codes where qr_token = v_token limit 1;
  if v_qr.id is null then
    perform public.aset_record_qr_scan(null, null, 'invalid', null);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if v_qr.status = 'revoked' then
    perform public.aset_record_qr_scan(v_qr.asset_id, v_qr.id, 'revoked', null);
    return jsonb_build_object('ok', false, 'reason', 'revoked');
  end if;

  select * into v_asset from public.aset_assets where id = v_qr.asset_id limit 1;
  if v_asset.id is null then
    perform public.aset_record_qr_scan(v_qr.asset_id, v_qr.id, 'not_found', null);
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_asset.visibility = 'private' and v_asset.owner_id <> auth.uid() then
    perform public.aset_record_qr_scan(v_asset.id, v_qr.id, 'unauthorized', null);
    return jsonb_build_object('ok', false, 'reason', 'unauthorized');
  end if;

  perform public.aset_record_qr_scan(v_asset.id, v_qr.id, 'success', 'qr_scan');
  return jsonb_build_object(
    'ok', true,
    'id', v_asset.id,
    'asset_code', v_asset.asset_code,
    'name', v_asset.name,
    'condition', v_asset.condition,
    'status', v_asset.status,
    'category', (select name from public.aset_categories where id = v_asset.category_id),
    'location', (select name from public.aset_locations where id = v_asset.location_id)
  );
end $$;

create or replace function public.aset_regenerate_qr(p_asset_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_asset public.aset_assets%rowtype;
  v_role public.aset_user_role;
  v_token text;
  v_qr public.aset_qr_codes%rowtype;
begin
  if auth.uid() is null then raise exception 'Autentikasi diperlukan'; end if;
  select role into v_role from public.aset_profiles where id = auth.uid() and is_active = true;
  if v_role is null then raise exception 'Akses ditolak'; end if;
  select * into v_asset from public.aset_assets where id = p_asset_id;
  if v_asset.id is null then raise exception 'Aset tidak ditemukan'; end if;
  if v_asset.visibility = 'shared' and v_role not in ('admin','staff') then raise exception 'Akses ditolak'; end if;
  if v_asset.visibility = 'private' and v_asset.owner_id <> auth.uid() then raise exception 'Akses ditolak'; end if;

  v_token := public.aset_make_qr_token();
  select * into v_qr from public.aset_qr_codes where asset_id = p_asset_id;
  if v_qr.id is null then
    insert into public.aset_qr_codes (asset_id, qr_token)
    values (p_asset_id, v_token)
    returning * into v_qr;
  else
    update public.aset_qr_codes
      set qr_token = v_token,
          status = 'active',
          revoked_at = null,
          revoked_by = null,
          regenerate_count = regenerate_count + 1,
          generated_at = now()
      where id = v_qr.id
      returning * into v_qr;
  end if;
  return jsonb_build_object('ok', true, 'qr_token', v_qr.qr_token, 'status', v_qr.status);
end $$;

create or replace function public.aset_revoke_qr(p_asset_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_asset public.aset_assets%rowtype;
  v_role public.aset_user_role;
begin
  if auth.uid() is null then raise exception 'Autentikasi diperlukan'; end if;
  select role into v_role from public.aset_profiles where id = auth.uid() and is_active = true;
  if v_role is null then raise exception 'Akses ditolak'; end if;
  select * into v_asset from public.aset_assets where id = p_asset_id;
  if v_asset.id is null then raise exception 'Aset tidak ditemukan'; end if;
  if v_asset.visibility = 'shared' and v_role not in ('admin','staff') then raise exception 'Akses ditolak'; end if;
  if v_asset.visibility = 'private' and v_asset.owner_id <> auth.uid() then raise exception 'Akses ditolak'; end if;

  update public.aset_qr_codes
    set status = 'revoked', revoked_at = now(), revoked_by = auth.uid()
    where asset_id = p_asset_id;
  if not found then
    insert into public.aset_qr_codes (asset_id, qr_token, status, revoked_at, revoked_by)
    values (p_asset_id, public.aset_make_qr_token(), 'revoked', now(), auth.uid());
  end if;
  return jsonb_build_object('ok', true, 'status', 'revoked');
end $$;

create or replace function public.aset_record_qr_action(p_asset_id uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.aset_record_qr_scan(
    p_asset_id,
    (select id from public.aset_qr_codes where asset_id = p_asset_id),
    'success',
    p_action
  );
end $$;

revoke all on public.aset_record_qr_scan(uuid,bigint,text,text) from public;
revoke all on public.aset_resolve_asset_code(text) from public;
revoke all on public.aset_resolve_qr(text) from public;
revoke all on public.aset_regenerate_qr(uuid) from public;
revoke all on public.aset_revoke_qr(uuid) from public;
revoke all on public.aset_record_qr_action(uuid,text) from public;
revoke all on public.aset_make_qr_token() from public;

grant execute on function public.aset_resolve_asset_code(text) to authenticated;
grant execute on function public.aset_resolve_qr(text) to authenticated;
grant execute on function public.aset_regenerate_qr(uuid) to authenticated;
grant execute on function public.aset_revoke_qr(uuid) to authenticated;
grant execute on function public.aset_record_qr_action(uuid,text) to authenticated;
