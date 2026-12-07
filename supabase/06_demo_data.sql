-- LANILA ASET - repeatable demo database seed
-- Run after 01_schema.sql, 02_rls.sql, and 04_wealth.sql.
-- Demo rows are isolated through aset_demo_registry and are never mixed with real rows.

create table if not exists public.aset_demo_registry (
  batch_id text not null,
  entity_type text not null,
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (batch_id, entity_type, entity_id)
);
create index if not exists idx_aset_demo_registry_entity
  on public.aset_demo_registry(entity_type, entity_id);

alter table public.aset_demo_registry enable row level security;
drop policy if exists "aset_demo_registry admin" on public.aset_demo_registry;
create policy "aset_demo_registry admin" on public.aset_demo_registry
  for select to authenticated using (public.aset_current_role() = 'admin');

create or replace function public.aset_demo_reset(p_batch text default 'lanila-demo-v1')
returns integer language plpgsql security definer set search_path = public as $$
declare v_count integer := 0;
begin
  if public.aset_current_role() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat mereset data demo';
  end if;

  delete from public.aset_loans
  where asset_id in (
    select entity_id from public.aset_demo_registry
    where batch_id = p_batch and entity_type = 'asset'
  ) or id in (
    select entity_id from public.aset_demo_registry
    where batch_id = p_batch and entity_type = 'loan'
  );

  delete from public.aset_maintenances
  where asset_id in (
    select entity_id from public.aset_demo_registry
    where batch_id = p_batch and entity_type = 'asset'
  ) or id in (
    select entity_id from public.aset_demo_registry
    where batch_id = p_batch and entity_type = 'maintenance'
  );

  delete from public.aset_assets
  where id in (
    select entity_id from public.aset_demo_registry
    where batch_id = p_batch and entity_type = 'asset'
  );

  delete from public.aset_employees
  where id in (
    select entity_id from public.aset_demo_registry
    where batch_id = p_batch and entity_type = 'employee'
  );
  delete from public.aset_locations
  where id in (
    select entity_id from public.aset_demo_registry
    where batch_id = p_batch and entity_type = 'location'
  );
  delete from public.aset_categories
  where id in (
    select entity_id from public.aset_demo_registry
    where batch_id = p_batch and entity_type = 'category'
  );

  get diagnostics v_count = row_count;
  delete from public.aset_demo_registry where batch_id = p_batch;
  return v_count;
end $$;

revoke execute on function public.aset_demo_reset(text) from public;
grant execute on function public.aset_demo_reset(text) to authenticated;

create or replace function public.aset_demo_seed(p_reset boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_batch text := 'lanila-demo-v1';
  v_category_ids uuid[];
  v_location_ids uuid[];
  v_employee_ids uuid[];
  v_asset_ids uuid[];
  i integer;
  v_category_names text[] := array[
    'Demo - Elektronik','Demo - Furniture','Demo - Kendaraan','Demo - Peralatan Kantor','Demo - Mesin','Demo - Infrastruktur IT','Demo - Aset Lainnya'
  ];
  v_location_names text[] := array[
    'Demo - Gedung Utama - Lantai 1','Demo - Gedung Utama - Lantai 2','Demo - Gedung Utama - Lantai 3',
    'Demo - Gedung Utama - Lantai 4','Demo - Gudang Pusat - Rak A','Demo - Gudang Pusat - Rak B',
    'Demo - Cabang Bandung','Demo - Parkiran Utama'
  ];
  v_employee_names text[] := array[
    'Ahmad Fauzi','Dewi Lestari','Rizky Pratama','Siti Nurhaliza','Bayu Saputra',
    'Nadia Putri','Arif Hidayat','Maya Kartika','Dimas Wijaya','Rina Amelia',
    'Fajar Maulana','Intan Permata','Yoga Setiawan','Lina Marlina','Galih Ramadhan',
    'Putri Ayu','Hendra Kusuma','Rani Safitri','Andi Prakoso','Sinta Dewi',
    'Taufik Rahman','Nabila Az Zahra','Reza Nugraha','Vina Oktaviani','Budi Santoso'
  ];
  v_departments text[] := array['Operasional','IT','Keuangan','HR','Produksi','Umum'];
  v_asset_names text[] := array[
    'Laptop Lenovo','Laptop Dell','Printer LaserJet','Proyektor Kantor','Monitor Kantor',
    'AC Split 1 PK','Kursi Kerja','Meja Kerja','UPS Kantor','Kamera Operasional'
  ];
begin
  if public.aset_current_role() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat membuat data demo';
  end if;
  if p_reset then perform public.aset_demo_reset(v_batch); end if;

  v_category_ids := array[]::uuid[];
  for i in 1..7 loop
    declare
      v_id uuid := ('a0000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid;
      v_demo_id uuid;
    begin
      insert into public.aset_categories(id,name,description)
      values(v_id,v_category_names[i],'Data demo Lanila Aset')
      on conflict(name) do nothing;
      select id into v_demo_id from public.aset_categories where name = v_category_names[i];
      if v_demo_id = v_id then
        v_category_ids := array_append(v_category_ids,v_id);
        insert into public.aset_demo_registry(batch_id,entity_type,entity_id)
        values(v_batch,'category',v_id) on conflict do nothing;
      end;
    end;
  end loop;

  v_location_ids := array[]::uuid[];
  for i in 1..8 loop
    declare
      v_id uuid := ('b0000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid;
      v_demo_id uuid;
    begin
      insert into public.aset_locations(id,name,description)
      values(v_id,v_location_names[i],'Lokasi demonstrasi')
      on conflict(name) do nothing;
      select id into v_demo_id from public.aset_locations where name = v_location_names[i];
      if v_demo_id = v_id then
        v_location_ids := array_append(v_location_ids,v_id);
        insert into public.aset_demo_registry(batch_id,entity_type,entity_id)
        values(v_batch,'location',v_id) on conflict do nothing;
      end;
    end;
  end loop;

  v_employee_ids := array[]::uuid[];
  for i in 1..25 loop
    declare
      v_id uuid := ('c0000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid;
      v_number text := 'EMP-DEMO-'||lpad(i::text,3,'0');
      v_demo_id uuid;
    begin
      insert into public.aset_employees(id,full_name,employee_number,department,position,phone,email,is_active)
      values(v_id,v_employee_names[i],v_number,v_departments[((i-1)%6)+1],
             case when i%4=0 then 'Supervisor' when i%3=0 then 'Senior Staff' else 'Staff' end,
             '0812-'||lpad((10000000+(i-1)*731)::text,8,'0'),
             lower(replace(v_employee_names[i],' ','.'))||'@lanila.id',
             i<=23)
      on conflict(employee_number) do nothing;
      select id into v_demo_id from public.aset_employees where employee_number = v_number;
      if v_demo_id = v_id then
        v_employee_ids := array_append(v_employee_ids,v_id);
        insert into public.aset_demo_registry(batch_id,entity_type,entity_id)
        values(v_batch,'employee',v_id) on conflict do nothing;
      end;
    end;
  end loop;

  v_asset_ids := array[]::uuid[];
  for i in 1..128 loop
    declare
      v_id uuid := ('d0000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid;
      v_status public.aset_status;
      v_condition public.aset_condition;
      v_price numeric(15,2);
      v_acq date := current_date - ((365+(i*29)%1460)||' days')::interval;
      v_name text := v_asset_names[((i-1)%10)+1]||case when i>10 then ' #'||i::text else '' end;
    begin
      v_status := case
        when i>126 then 'dihapus'
        else 'aktif' end;
      v_condition := case
        when i<=105 then 'baik'
        when i<=120 then 'rusak_ringan'
        when i<=126 then 'rusak_berat'
        else 'hilang' end;
      v_price := case when ((i-1)%7)=2 then 220000000
                      when ((i-1)%7)=5 then 8500000
                      else 1800000+(i%18)*850000 end;
      insert into public.aset_assets(
        id,asset_code,name,category_id,brand,model,serial_number,acquisition_date,
        acquisition_price,location_id,responsible_employee_id,condition,status,
        asset_class,visibility,currency,current_value,valuation_source,valued_at,
        valuation_note,extra
      ) values(
        v_id,'LAN-DEMO-'||lpad(i::text,4,'0'),v_name,v_category_ids[((i-1)%7)+1],
        'Demo','Model-'||i,'SN-LAN-'||2024||lpad(i::text,4,'0'),v_acq,v_price,
        v_location_ids[((i-1)%8)+1],v_employee_ids[((i-1)%25)+1],v_condition,v_status,
        case when ((i-1)%7)=2 then 'vehicle' when ((i-1)%7)=5 then 'property' else 'valuable' end,
        'shared','IDR',round(v_price*(62+(i%30))/100.0,2),'manual',now(),
        'Estimasi nilai demo','{"demo":true,"batch":"lanila-demo-v1"}'::jsonb
      ) on conflict(asset_code) do nothing;
      declare v_demo_id uuid; begin
        select id into v_demo_id from public.aset_assets where asset_code = 'LAN-DEMO-'||lpad(i::text,4,'0');
        if v_demo_id = v_id then
          v_asset_ids := array_append(v_asset_ids,v_id);
          insert into public.aset_demo_registry(batch_id,entity_type,entity_id)
          values(v_batch,'asset',v_id) on conflict do nothing;
        end;
      end;
    end;
  end loop;

  for i in 0..24 loop
    declare
      v_asset uuid := v_asset_ids[((i%40)+1)];
      v_employee uuid := v_employee_ids[((i*3)%25)+1];
      v_loan uuid := ('e0000000-0000-4000-8000-' || lpad((i+1)::text,12,'0'))::uuid;
      v_loan_date date;
      v_due date;
      v_return date;
    begin
      if i<12 then
        v_loan_date := current_date-(i%8+2);
        v_due := case when i<3 then current_date-(i+2) else current_date+(3+i) end;
        v_return := null;
      else
        v_loan_date := current_date-(100+i*7);
        v_due := v_loan_date+7;
        v_return := v_due+(i%4);
      end if;
      insert into public.aset_loans(
        id,asset_id,employee_id,loan_date,due_date,return_date,status,
        condition_out,condition_in,notes
      ) values(
        v_loan,v_asset,v_employee,v_loan_date,v_due,v_return,
        case when v_return is not null then 'dikembalikan'
             when v_due<current_date then 'terlambat' else 'dipinjam' end,
        'baik',case when v_return is not null then 'baik' else null end,
        'Transaksi data demo Lanila Aset'
      ) on conflict(id) do update set
        return_date=excluded.return_date,status=excluded.status,condition_in=excluded.condition_in;
      insert into public.aset_demo_registry(batch_id,entity_type,entity_id)
      values(v_batch,'loan',v_loan) on conflict do nothing;
    end;
  end loop;

  for i in 0..31 loop
    declare
      v_asset uuid := case when i<8 then v_asset_ids[40+i] else v_asset_ids[48+((i-8)*3)%78] end;
      v_maint uuid := ('f0000000-0000-4000-8000-' || lpad((i+1)::text,12,'0'))::uuid;
      v_completed date;
      v_status public.aset_maintenance_status;
    begin
      if i<8 then
        v_status := 'terjadwal';
        v_completed := null;
      else
        v_status := 'selesai';
        v_completed := current_date-(i*11+5);
      end if;
      insert into public.aset_maintenances(
        id,asset_id,title,description,scheduled_date,completed_date,interval_days,cost,
        status,performed_by,responsible_employee_id
      ) values(
        v_maint,v_asset,
        case when i%2=0 then 'Pemeriksaan berkala' else 'Perawatan preventif' end,
        'Pekerjaan demonstrasi perawatan aset',
        case when i<8 then
          case when i<2 then current_date-(i+3) else current_date+(i*4+2) end
          else v_completed-3 end,
        v_completed,90,500000+i*125000,v_status,
        v_employee_names[(i%25)+1],v_employee_ids[(i%25)+1]
      ) on conflict(id) do update set
        status=excluded.status,completed_date=excluded.completed_date,
        responsible_employee_id=excluded.responsible_employee_id;
      insert into public.aset_demo_registry(batch_id,entity_type,entity_id)
      values(v_batch,'maintenance',v_maint) on conflict do nothing;
    end;
  end loop;

  return jsonb_build_object(
    'batch',v_batch,'assets',128,'categories',7,'locations',8,
    'employees',25,'loans',25,'maintenance',32
  );
end $$;

revoke execute on function public.aset_demo_seed(boolean) from public;
grant execute on function public.aset_demo_seed(boolean) to authenticated;
