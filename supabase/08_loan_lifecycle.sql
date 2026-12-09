-- Additive loan lifecycle workflow. Existing loan rows remain intact and are
-- treated as active/returned using their existing return_date.

do $$ begin
  create type public.aset_loan_workflow_status as enum (
    'pending_approval', 'approved', 'rejected', 'ready_for_handover',
    'active', 'return_requested', 'inspection', 'returned', 'overdue', 'cancelled'
  );
exception when duplicate_object then null; end $$;

alter table public.aset_loans
  add column if not exists workflow_status public.aset_loan_workflow_status
    not null default 'active',
  add column if not exists approval_by uuid references public.aset_profiles(id) on delete set null,
  add column if not exists approval_at timestamptz,
  add column if not exists approval_notes text,
  add column if not exists rejection_reason text,
  add column if not exists handover_date date,
  add column if not exists handover_by uuid references public.aset_profiles(id) on delete set null,
  add column if not exists borrower_confirmed_at timestamptz,
  add column if not exists initial_accessories jsonb not null default '[]'::jsonb,
  add column if not exists handover_photo_paths text[] not null default '{}',
  add column if not exists handover_notes text,
  add column if not exists return_received_by uuid references public.aset_profiles(id) on delete set null,
  add column if not exists returned_accessories jsonb not null default '[]'::jsonb,
  add column if not exists return_photo_paths text[] not null default '{}',
  add column if not exists return_notes text,
  add column if not exists inspection_completed_at timestamptz,
  add column if not exists damage_description text;

update public.aset_loans
set workflow_status = 'returned'
where return_date is not null and workflow_status <> 'returned';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'aset_loans_rejection_reason_required') then
    alter table public.aset_loans
      add constraint aset_loans_rejection_reason_required
      check (workflow_status <> 'rejected' or nullif(btrim(rejection_reason), '') is not null);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'aset_loans_damage_description_required') then
    alter table public.aset_loans
      add constraint aset_loans_damage_description_required
      check (
        condition_in not in ('rusak_ringan', 'rusak_berat', 'hilang')
        or nullif(btrim(damage_description), '') is not null
        or return_date is null
        or inspection_completed_at is null
      );
  end if;
end $$;

-- Reservation ranges include both the requested loan date and due date.
create extension if not exists btree_gist;
drop index if exists public.uq_aset_loans_one_active;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'aset_loans_no_overlapping_reservations') then
    alter table public.aset_loans
      add constraint aset_loans_no_overlapping_reservations
      exclude using gist (
        asset_id with =,
        daterange(loan_date, due_date, '[]') with &&
      )
      where (workflow_status in (
        'pending_approval', 'approved', 'ready_for_handover',
        'active', 'return_requested', 'inspection'
      ));
  end if;
end $$;

create table if not exists public.aset_loan_events (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.aset_loans(id) on delete restrict,
  from_status public.aset_loan_workflow_status,
  to_status public.aset_loan_workflow_status not null,
  actor_id uuid references public.aset_profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists idx_aset_loan_events_loan
  on public.aset_loan_events(loan_id, created_at);

alter table public.aset_loan_events enable row level security;
drop policy if exists "aset_loan_events read" on public.aset_loan_events;
create policy "aset_loan_events read" on public.aset_loan_events
  for select to authenticated
  using (public.aset_current_role() in ('admin', 'staff'));

create or replace function public.aset_guard_loan_workflow()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' and new.workflow_status not in ('active', 'pending_approval') then
    raise exception 'Peminjaman baru hanya dapat dibuat sebagai permintaan atau pinjaman lama';
  end if;
  if tg_op = 'UPDATE'
     and old.return_date is null
     and new.return_date is not null
     and current_setting('aset.loan_transition', true) is distinct from 'on' then
    raise exception 'Pengembalian harus diproses melalui aset_transition_loan';
  end if;
  if tg_op = 'UPDATE'
     and new.workflow_status is distinct from old.workflow_status
     and current_setting('aset.loan_transition', true) is distinct from 'on' then
    raise exception 'Loan workflow status must be changed through aset_transition_loan';
  end if;
  return new;
end $$;

drop trigger if exists trg_aset_loan_workflow_guard on public.aset_loans;
create trigger trg_aset_loan_workflow_guard
  before insert or update on public.aset_loans
  for each row execute function public.aset_guard_loan_workflow();

create or replace function public.aset_log_loan_workflow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.aset_loan_events(loan_id, to_status, actor_id)
    values(new.id, new.workflow_status, auth.uid());
  elsif new.workflow_status is distinct from old.workflow_status then
    insert into public.aset_loan_events(loan_id, from_status, to_status, actor_id, notes)
    values(new.id, old.workflow_status, new.workflow_status, auth.uid(),
           case new.workflow_status
             when 'approved' then new.approval_notes
             when 'rejected' then new.rejection_reason
             when 'active' then new.handover_notes
             when 'returned' then new.return_notes
             else null
           end);
  end if;
  return null;
end $$;

drop trigger if exists trg_aset_loan_workflow_audit on public.aset_loans;
create trigger trg_aset_loan_workflow_audit
  after insert or update on public.aset_loans
  for each row execute function public.aset_log_loan_workflow();

-- Preserve legacy immediate loans while only activating assets on successful handover.
create or replace function public.aset_sync_loan()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.return_date is null and new.workflow_status = 'active' then
    if exists (
      select 1 from public.aset_assets
      where id = new.asset_id and status <> 'aktif'
    ) then
      raise exception 'Aset tidak berstatus Aktif, tidak dapat dipinjam';
    end if;
    update public.aset_assets set status = 'dipinjam' where id = new.asset_id;
  elsif tg_op = 'UPDATE'
        and old.workflow_status is distinct from 'active'
        and new.workflow_status = 'active'
        and new.return_date is null then
    if exists (
      select 1 from public.aset_assets
      where id = new.asset_id and status <> 'aktif'
    ) then
      raise exception 'Aset tidak berstatus Aktif, tidak dapat diserahterimakan';
    end if;
    update public.aset_assets set status = 'dipinjam' where id = new.asset_id;
  elsif tg_op = 'UPDATE' and old.return_date is null and new.return_date is not null then
    new.status := 'dikembalikan';
    new.workflow_status := 'returned';
    update public.aset_assets
       set status = case
         when new.condition_in in ('rusak_ringan', 'rusak_berat') then 'perawatan'::public.aset_status
         when new.condition_in = 'hilang' then 'dihapus'::public.aset_status
         else 'aktif'::public.aset_status
       end,
       condition = coalesce(new.condition_in, condition)
     where id = new.asset_id;
  end if;
  return new;
end $$;

create or replace function public.aset_transition_loan(
  p_loan_id uuid,
  p_target public.aset_loan_workflow_status,
  p_details jsonb default '{}'::jsonb
)
returns public.aset_loans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loan public.aset_loans%rowtype;
  v_allowed boolean := false;
  v_condition public.aset_condition;
  v_note text;
begin
  if public.aset_current_role() is null
     or public.aset_current_role() not in ('admin', 'staff') then
    raise exception 'Tidak memiliki izin untuk mengubah alur peminjaman';
  end if;

  select * into v_loan
  from public.aset_loans
  where id = p_loan_id
  for update;
  if not found then raise exception 'Peminjaman tidak ditemukan'; end if;

  v_allowed := case v_loan.workflow_status
    when 'pending_approval' then p_target in ('approved', 'rejected', 'cancelled')
    when 'approved' then p_target in ('ready_for_handover', 'cancelled')
    when 'ready_for_handover' then p_target in ('active', 'cancelled')
    when 'active' then p_target = 'return_requested'
    when 'overdue' then p_target = 'return_requested'
    when 'return_requested' then p_target = 'inspection'
    when 'inspection' then p_target = 'returned'
    else false
  end;
  if not v_allowed or p_target = 'overdue' then
    raise exception 'Transisi status peminjaman tidak valid: % -> %', v_loan.workflow_status, p_target;
  end if;

  v_note := nullif(btrim(p_details->>'notes'), '');
  perform set_config('aset.loan_transition', 'on', true);

  if p_target = 'rejected' then
    if nullif(btrim(p_details->>'rejection_reason'), '') is null then
      raise exception 'Alasan penolakan wajib diisi';
    end if;
    update public.aset_loans set
      workflow_status = p_target,
      approval_by = auth.uid(),
      approval_at = now(),
      rejection_reason = btrim(p_details->>'rejection_reason')
    where id = p_loan_id returning * into v_loan;
  elsif p_target = 'approved' then
    update public.aset_loans set
      workflow_status = p_target,
      approval_by = auth.uid(),
      approval_at = now(),
      approval_notes = v_note
    where id = p_loan_id returning * into v_loan;
  elsif p_target = 'active' then
    if nullif(p_details->>'handover_date', '') is null
       or nullif(p_details->>'handover_by', '') is null
       or (p_details->>'handover_by')::uuid is distinct from auth.uid()
       or (p_details->>'handover_date')::date > current_date
       or coalesce((p_details->>'borrower_confirmed')::boolean, false) is false then
      raise exception 'Tanggal, administrator, dan konfirmasi penerimaan wajib direkam';
    end if;
    if exists (
      select 1 from public.aset_assets
      where id = v_loan.asset_id and condition <> 'baik'
    ) then
      raise exception 'Aset dengan kondisi selain Baik tidak dapat diserahterimakan';
    end if;
    update public.aset_loans set
      workflow_status = p_target,
      handover_date = (p_details->>'handover_date')::date,
      handover_by = auth.uid(),
      borrower_confirmed_at = now(),
      condition_out = coalesce((p_details->>'condition_out')::public.aset_condition, condition_out),
      initial_accessories = coalesce(p_details->'accessories', '[]'::jsonb),
      handover_photo_paths = array(select jsonb_array_elements_text(coalesce(p_details->'photo_paths', '[]'::jsonb))),
      handover_notes = v_note
    where id = p_loan_id returning * into v_loan;
  elsif p_target = 'returned' then
    if nullif(p_details->>'return_date', '') is null
       or nullif(p_details->>'condition_in', '') is null
       or nullif(p_details->>'return_received_by', '') is null then
      raise exception 'Tanggal kembali, kondisi, dan penerima wajib direkam';
    end if;
    if (p_details->>'return_received_by')::uuid is distinct from auth.uid()
       or (p_details->>'return_date')::date < v_loan.loan_date
       or (p_details->>'return_date')::date > current_date then
      raise exception 'Penerima atau tanggal pengembalian tidak valid';
    end if;
    v_condition := (p_details->>'condition_in')::public.aset_condition;
    if v_condition in ('rusak_ringan', 'rusak_berat', 'hilang')
       and nullif(btrim(p_details->>'damage_description'), '') is null then
      raise exception 'Deskripsi kerusakan atau kehilangan wajib diisi';
    end if;
    update public.aset_loans set
      workflow_status = p_target,
      return_date = (p_details->>'return_date')::date,
      condition_in = v_condition,
      return_received_by = auth.uid(),
      returned_accessories = coalesce(p_details->'accessories', '[]'::jsonb),
      return_photo_paths = array(select jsonb_array_elements_text(coalesce(p_details->'photo_paths', '[]'::jsonb))),
      return_notes = v_note,
      damage_description = nullif(btrim(p_details->>'damage_description'), ''),
      inspection_completed_at = now()
    where id = p_loan_id returning * into v_loan;
    if v_condition in ('rusak_ringan', 'rusak_berat') then
      if not exists (
        select 1 from public.aset_maintenances where loan_id = v_loan.id
      ) then
        insert into public.aset_maintenances (
          asset_id, loan_id, maintenance_number, title, description,
          maintenance_type, priority, scheduled_date, status, work_status, created_by
        ) values (
          v_loan.asset_id, v_loan.id,
          'MT-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
          'Pemeriksaan aset setelah pengembalian',
          nullif(btrim(p_details->>'damage_description'), ''),
          'corrective','tinggi',
          coalesce(v_loan.return_date, current_date), 'terjadwal','assigned',auth.uid()
        );
      end if;
    end if;
  else
    update public.aset_loans set workflow_status = p_target
    where id = p_loan_id returning * into v_loan;
  end if;

  return v_loan;
end $$;

revoke all on function public.aset_transition_loan(uuid, public.aset_loan_workflow_status, jsonb) from public;
grant execute on function public.aset_transition_loan(uuid, public.aset_loan_workflow_status, jsonb) to authenticated;

create or replace function public.aset_process_loan_return(
  p_loan_id uuid,
  p_details jsonb
)
returns public.aset_loans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loan public.aset_loans%rowtype;
begin
  if public.aset_current_role() is null
     or public.aset_current_role() not in ('admin', 'staff') then
    raise exception 'Tidak memiliki izin untuk memproses pengembalian';
  end if;

  select * into v_loan
  from public.aset_loans
  where id = p_loan_id
  for update;
  if not found then raise exception 'Peminjaman tidak ditemukan'; end if;

  if v_loan.workflow_status = 'returned' then
    if v_loan.return_date = (p_details->>'return_date')::date
       and v_loan.condition_in = (p_details->>'condition_in')::public.aset_condition then
      return v_loan;
    end if;
    raise exception 'Pengembalian untuk peminjaman ini sudah tercatat';
  end if;

  if v_loan.workflow_status = 'active' then
    perform public.aset_transition_loan(p_loan_id, 'return_requested', '{}'::jsonb);
    v_loan.workflow_status := 'return_requested';
  end if;
  if v_loan.workflow_status = 'return_requested' then
    perform public.aset_transition_loan(p_loan_id, 'inspection', '{}'::jsonb);
    v_loan.workflow_status := 'inspection';
  end if;
  if v_loan.workflow_status <> 'inspection' then
    raise exception 'Status peminjaman tidak dapat diproses sebagai pengembalian';
  end if;

  perform public.aset_transition_loan(p_loan_id, 'returned', p_details);
  select * into v_loan from public.aset_loans where id = p_loan_id;
  return v_loan;
end $$;

revoke all on function public.aset_process_loan_return(uuid, jsonb) from public;
grant execute on function public.aset_process_loan_return(uuid, jsonb) to authenticated;

create or replace view public.aset_v_loans_workflow
with (security_invoker = true) as
select l.*,
  case
    when l.workflow_status = 'active' and l.return_date is null
      and l.due_date < current_date then 'overdue'::public.aset_loan_workflow_status
    else l.workflow_status
  end as calculated_workflow_status,
  case
    when l.return_date is null and l.due_date < current_date
      then current_date - l.due_date
    else 0
  end as overdue_days
from public.aset_loans l;

grant select on public.aset_v_loans_workflow to authenticated;
