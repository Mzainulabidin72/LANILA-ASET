-- LANILA ASET - demo integrity validation and report
-- Re-runnable, read-only, and restricted to admin users.

create or replace function public.aset_demo_validate(p_batch text default 'lanila-demo-v1')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_assets integer;
  v_categories integer;
  v_locations integer;
  v_employees integer;
  v_loans integer;
  v_active_loans integer;
  v_overdue_loans integer;
  v_returned_loans integer;
  v_maintenance integer;
  v_scheduled_maintenance integer;
  v_overdue_maintenance integer;
  v_completed_maintenance integer;
  v_bad_asset_relationships integer;
  v_bad_loan_relationships integer;
  v_bad_maintenance_relationships integer;
  v_inconsistent_availability integer;
  v_negative_money integer;
  v_bad_dates integer;
begin
  if public.aset_current_role() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat memvalidasi data demo';
  end if;

  select count(*) into v_assets
  from public.aset_assets a
  join public.aset_demo_registry r
    on r.entity_id = a.id and r.entity_type = 'asset' and r.batch_id = p_batch;

  select count(*) into v_categories
  from public.aset_categories c
  join public.aset_demo_registry r
    on r.entity_id = c.id and r.entity_type = 'category' and r.batch_id = p_batch;

  select count(*) into v_locations
  from public.aset_locations l
  join public.aset_demo_registry r
    on r.entity_id = l.id and r.entity_type = 'location' and r.batch_id = p_batch;

  select count(*) into v_employees
  from public.aset_employees e
  join public.aset_demo_registry r
    on r.entity_id = e.id and r.entity_type = 'employee' and r.batch_id = p_batch;

  select count(*),
         count(*) filter (where l.return_date is null),
         count(*) filter (where l.return_date is null and l.due_date is not null and l.due_date < current_date),
         count(*) filter (where l.return_date is not null)
  into v_loans, v_active_loans, v_overdue_loans, v_returned_loans
  from public.aset_loans l
  join public.aset_demo_registry r
    on r.entity_id = l.id and r.entity_type = 'loan' and r.batch_id = p_batch;

  select count(*),
         count(*) filter (where m.status = 'terjadwal'),
         count(*) filter (where m.status = 'terjadwal' and m.scheduled_date < current_date),
         count(*) filter (where m.status = 'selesai')
  into v_maintenance, v_scheduled_maintenance, v_overdue_maintenance, v_completed_maintenance
  from public.aset_maintenances m
  join public.aset_demo_registry r
    on r.entity_id = m.id and r.entity_type = 'maintenance' and r.batch_id = p_batch;

  select count(*) into v_bad_asset_relationships
  from public.aset_assets a
  join public.aset_demo_registry r
    on r.entity_id = a.id and r.entity_type = 'asset' and r.batch_id = p_batch
  where (a.category_id is not null and not exists (select 1 from public.aset_categories c where c.id = a.category_id))
     or (a.location_id is not null and not exists (select 1 from public.aset_locations l where l.id = a.location_id))
     or (a.responsible_employee_id is not null and not exists (select 1 from public.aset_employees e where e.id = a.responsible_employee_id));

  select count(*) into v_bad_loan_relationships
  from public.aset_loans l
  join public.aset_demo_registry r
    on r.entity_id = l.id and r.entity_type = 'loan' and r.batch_id = p_batch
  where not exists (select 1 from public.aset_assets a where a.id = l.asset_id)
     or not exists (select 1 from public.aset_employees e where e.id = l.employee_id)
     or l.loan_date > coalesce(l.due_date, l.loan_date)
     or (l.return_date is not null and l.return_date < l.loan_date);

  select count(*) into v_bad_maintenance_relationships
  from public.aset_maintenances m
  join public.aset_demo_registry r
    on r.entity_id = m.id and r.entity_type = 'maintenance' and r.batch_id = p_batch
  where not exists (select 1 from public.aset_assets a where a.id = m.asset_id)
     or (m.responsible_employee_id is not null and not exists (select 1 from public.aset_employees e where e.id = m.responsible_employee_id))
     or (m.completed_date is not null and m.completed_date < m.scheduled_date);

  select count(*) into v_inconsistent_availability
  from public.aset_assets a
  join public.aset_demo_registry r
    on r.entity_id = a.id and r.entity_type = 'asset' and r.batch_id = p_batch
  where (exists (select 1 from public.aset_loans l where l.asset_id = a.id and l.return_date is null) and a.status <> 'dipinjam')
     or (not exists (select 1 from public.aset_loans l where l.asset_id = a.id and l.return_date is null)
         and exists (select 1 from public.aset_maintenances m where m.asset_id = a.id and m.status = 'terjadwal')
         and a.status <> 'perawatan');

  select count(*) into v_negative_money
  from public.aset_assets a
  join public.aset_demo_registry r
    on r.entity_id = a.id and r.entity_type = 'asset' and r.batch_id = p_batch
  where a.acquisition_price < 0 or (a.current_value is not null and a.current_value < 0);

  select count(*) into v_bad_dates
  from public.aset_assets a
  join public.aset_demo_registry r
    on r.entity_id = a.id and r.entity_type = 'asset' and r.batch_id = p_batch
  where a.acquisition_date > current_date;

  return jsonb_build_object(
    'batch', p_batch,
    'valid', v_assets = 128 and v_categories = 7 and v_locations = 8
      and v_employees >= 25 and v_loans = 25 and v_active_loans = 12
      and v_overdue_loans = 3 and v_returned_loans = 13
      and v_maintenance = 32 and v_scheduled_maintenance = 8
      and v_overdue_maintenance = 2 and v_completed_maintenance = 24
      and v_bad_asset_relationships = 0 and v_bad_loan_relationships = 0
      and v_bad_maintenance_relationships = 0 and v_inconsistent_availability = 0
      and v_negative_money = 0 and v_bad_dates = 0,
    'counts', jsonb_build_object(
      'assets', v_assets, 'categories', v_categories, 'locations', v_locations,
      'employees', v_employees, 'loans', v_loans, 'active_loans', v_active_loans,
      'overdue_loans', v_overdue_loans, 'returned_loans', v_returned_loans,
      'maintenance', v_maintenance, 'scheduled_maintenance', v_scheduled_maintenance,
      'overdue_maintenance', v_overdue_maintenance, 'completed_maintenance', v_completed_maintenance),
    'errors', jsonb_build_object(
      'bad_asset_relationships', v_bad_asset_relationships,
      'bad_loan_relationships', v_bad_loan_relationships,
      'bad_maintenance_relationships', v_bad_maintenance_relationships,
      'inconsistent_availability', v_inconsistent_availability,
      'negative_money', v_negative_money,
      'bad_acquisition_dates', v_bad_dates)
  );
end $$;

revoke execute on function public.aset_demo_validate(text) from public;
grant execute on function public.aset_demo_validate(text) to authenticated;
