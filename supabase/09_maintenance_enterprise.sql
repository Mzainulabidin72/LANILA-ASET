-- LANILA ASET - Enterprise maintenance management (safe additive migration)

do $$ begin
  create type public.aset_maintenance_type as enum (
    'preventif','corrective','inspeksi','prediktif','darurat'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.aset_maintenance_priority as enum ('rendah','normal','tinggi','kritis');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.aset_work_order_status as enum (
    'draft','assigned','in_progress','waiting_parts','completed','cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.aset_maintenance_expense_category as enum (
    'spare_part','labor','external_technician','transportation','inspection','other'
  );
exception when duplicate_object then null; end $$;

alter table public.aset_maintenances
  add column if not exists maintenance_number text,
  add column if not exists maintenance_type public.aset_maintenance_type,
  add column if not exists priority public.aset_maintenance_priority not null default 'normal',
  add column if not exists expected_completion_date date,
  add column if not exists notes text,
  add column if not exists initial_inspection text,
  add column if not exists diagnosis text,
  add column if not exists repair_actions text,
  add column if not exists final_condition public.aset_condition,
  add column if not exists final_condition_confirmed_by uuid references auth.users(id) on delete set null,
  add column if not exists final_condition_confirmed_at timestamptz,
  add column if not exists replacement_components text,
  add column if not exists spare_parts text,
  add column if not exists work_duration_minutes integer check (work_duration_minutes is null or work_duration_minutes >= 0),
  add column if not exists completion_notes text,
  add column if not exists department text,
  add column if not exists recurrence_end_date date,
  add column if not exists recurrence_parent_id uuid references public.aset_maintenances(id) on delete set null,
  add column if not exists loan_id uuid references public.aset_loans(id) on delete set null,
  add column if not exists work_status public.aset_work_order_status not null default 'draft';

update public.aset_maintenances
  set maintenance_number = 'MT-' || upper(substr(replace(id::text,'-',''),1,8))
  where maintenance_number is null;

create unique index if not exists uq_aset_maintenance_number on public.aset_maintenances(maintenance_number);
create index if not exists idx_aset_maint_type on public.aset_maintenances(maintenance_type);
create index if not exists idx_aset_maint_priority on public.aset_maintenances(priority);
create index if not exists idx_aset_maint_work_status on public.aset_maintenances(work_status);
create index if not exists idx_aset_maint_loan on public.aset_maintenances(loan_id);
create unique index if not exists uq_aset_maintenance_exact_schedule
  on public.aset_maintenances(asset_id, scheduled_date)
  where status = 'terjadwal';

create table if not exists public.aset_maintenance_expenses (
  id uuid primary key default gen_random_uuid(),
  maintenance_id uuid not null references public.aset_maintenances(id) on delete cascade,
  category public.aset_maintenance_expense_category not null,
  description text not null,
  quantity numeric(12,3) not null default 1 check (quantity >= 0),
  unit_cost numeric(15,2) not null default 0 check (unit_cost >= 0),
  total_cost numeric(15,2) generated always as (quantity * unit_cost) stored,
  expense_date date not null default current_date,
  document_path text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_aset_maint_expense_maint on public.aset_maintenance_expenses(maintenance_id);

create table if not exists public.aset_maintenance_documents (
  id uuid primary key default gen_random_uuid(),
  maintenance_id uuid not null references public.aset_maintenances(id) on delete cascade,
  kind text not null check (kind in ('before_photo','after_photo','document','diagnosis','other')),
  storage_path text not null,
  file_name text,
  mime_type text,
  notes text,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_aset_maint_document_maint on public.aset_maintenance_documents(maintenance_id);

create table if not exists public.aset_asset_condition_history (
  id bigint generated always as identity primary key,
  asset_id uuid not null references public.aset_assets(id) on delete cascade,
  maintenance_id uuid references public.aset_maintenances(id) on delete set null,
  previous_condition public.aset_condition,
  final_condition public.aset_condition not null,
  confirmed_by uuid references auth.users(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists idx_aset_condition_history_asset on public.aset_asset_condition_history(asset_id, created_at desc);

create table if not exists public.aset_maintenance_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid references auth.users(id) on delete cascade,
  maintenance_id uuid references public.aset_maintenances(id) on delete cascade,
  type text not null,
  title text not null,
  message text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_aset_maint_notification_recipient on public.aset_maintenance_notifications(recipient_id, is_read, created_at desc);

alter table public.aset_maintenance_expenses enable row level security;
alter table public.aset_maintenance_documents enable row level security;
alter table public.aset_asset_condition_history enable row level security;
alter table public.aset_maintenance_notifications enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'aset_maintenance_expenses',
    'aset_maintenance_documents',
    'aset_asset_condition_history',
    'aset_maintenance_notifications'
  ] loop
    execute format('drop policy if exists "%1$s read" on public.%1$s', t);
    execute format('drop policy if exists "%1$s insert" on public.%1$s', t);
    execute format('drop policy if exists "%1$s update" on public.%1$s', t);
    execute format('drop policy if exists "%1$s delete" on public.%1$s', t);
    if t = 'aset_maintenance_notifications' then
      execute format('create policy "%1$s read" on public.%1$s for select to authenticated using (recipient_id = auth.uid() or public.aset_current_role() = ''admin'')', t);
      execute format('create policy "%1$s insert" on public.%1$s for insert to authenticated with check (public.aset_current_role() in (''admin'',''staff''))', t);
      execute format('create policy "%1$s update" on public.%1$s for update to authenticated using (recipient_id = auth.uid() or public.aset_current_role() = ''admin'') with check (recipient_id = auth.uid() or public.aset_current_role() = ''admin'')', t);
    else
      execute format('create policy "%1$s read" on public.%1$s for select to authenticated using (public.aset_current_role() is not null)', t);
      execute format('create policy "%1$s insert" on public.%1$s for insert to authenticated with check (public.aset_current_role() in (''admin'',''staff''))', t);
      execute format('create policy "%1$s update" on public.%1$s for update to authenticated using (public.aset_current_role() in (''admin'',''staff'')) with check (public.aset_current_role() in (''admin'',''staff''))', t);
      execute format('create policy "%1$s delete" on public.%1$s for delete to authenticated using (public.aset_current_role() = ''admin'')', t);
    end if;
  end loop;
end $$;

-- Completion requires administrator confirmation and preserves/updates asset condition.
create or replace function public.aset_complete_maintenance()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_previous public.aset_condition;
begin
  if new.status = 'selesai' and old.status is distinct from 'selesai' then
    if new.final_condition is null
       or new.final_condition_confirmed_by is null
       or auth.uid() is null
       or public.aset_current_role() is distinct from 'admin' then
      raise exception 'Konfirmasi kondisi akhir oleh administrator wajib untuk menyelesaikan perawatan';
    end if;
    select condition into v_previous from public.aset_assets where id = new.asset_id;
    update public.aset_assets
      set condition = new.final_condition,
          status = case
            when new.final_condition in ('rusak_berat','hilang') then 'perawatan'::public.aset_status
            else 'aktif'::public.aset_status
          end
      where id = new.asset_id
        and status <> 'dihapus';
    if not exists (
      select 1 from public.aset_asset_condition_history
      where maintenance_id = new.id
    ) then
      insert into public.aset_asset_condition_history(
        asset_id, maintenance_id, previous_condition, final_condition, confirmed_by, notes
      ) values (
        new.asset_id, new.id, v_previous, new.final_condition,
        new.final_condition_confirmed_by, new.completion_notes
      );
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_aset_maintenance_completion on public.aset_maintenances;
create trigger trg_aset_maintenance_completion
  before update on public.aset_maintenances
  for each row execute function public.aset_complete_maintenance();

-- Prevent a damaged return from generating a second corrective maintenance record.
create or replace function public.aset_create_loan_damage_maintenance(
  p_loan_id uuid,
  p_asset_id uuid,
  p_description text,
  p_scheduled_date date
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id
  from public.aset_maintenances
  where loan_id = p_loan_id
  limit 1;
  if v_id is not null then
    return v_id;
  end if;
  insert into public.aset_maintenances(
    asset_id, loan_id, maintenance_number, title, description,
    maintenance_type, priority, scheduled_date, status, work_status, created_by
  ) values (
    p_asset_id, p_loan_id,
    'MT-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
    'Pemeriksaan aset setelah pengembalian',
    p_description,
    'corrective','tinggi',coalesce(p_scheduled_date,current_date),'terjadwal','assigned',auth.uid()
  ) returning id into v_id;
  return v_id;
end $$;

revoke all on function public.aset_create_loan_damage_maintenance(uuid,uuid,text,date) from public;
grant execute on function public.aset_create_loan_damage_maintenance(uuid,uuid,text,date) to authenticated;
