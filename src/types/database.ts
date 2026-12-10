import type { AssetClass, ValuationSource, Visibility } from './wealth'

export type UserRole = 'admin' | 'staff' | 'viewer'
export type AssetCondition = 'baik' | 'rusak_ringan' | 'rusak_berat' | 'hilang'
export type AssetStatus = 'aktif' | 'dipinjam' | 'perawatan' | 'dihapus'
export type LoanStatus = 'dipinjam' | 'dikembalikan' | 'terlambat'
export type LoanWorkflowStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'ready_for_handover'
  | 'active'
  | 'return_requested'
  | 'inspection'
  | 'returned'
  | 'overdue'
  | 'cancelled'
export type MaintenanceStatus = 'terjadwal' | 'selesai' | 'dibatalkan'
export type MaintenanceType = 'preventif' | 'corrective' | 'inspeksi' | 'prediktif' | 'darurat'
export type MaintenancePriority = 'rendah' | 'normal' | 'tinggi' | 'kritis'
export type MaintenanceWorkStatus = 'draft' | 'assigned' | 'in_progress' | 'waiting_parts' | 'completed' | 'cancelled'

export interface Profile {
  id: string
  full_name: string
  role: UserRole
  is_active: boolean
  created_at: string
}

export interface Category { id: string; name: string; description: string | null; created_at: string }
export interface Location { id: string; name: string; description: string | null; created_at: string }
export interface Employee {
  id: string
  full_name: string
  employee_number: string | null
  department: string | null
  position: string | null
  phone: string | null
  email: string | null
  is_active: boolean
  created_at: string
}

export interface Asset {
  id: string
  asset_code: string
  name: string
  category_id: string | null
  brand: string | null
  model: string | null
  serial_number: string | null
  acquisition_date: string | null
  acquisition_price: number
  location_id: string | null
  responsible_employee_id: string | null
  condition: AssetCondition
  status: AssetStatus
  photo_path: string | null
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  // --- modul kekayaan (04_wealth.sql) ---
  asset_class: AssetClass
  visibility: Visibility
  owner_id: string | null
  currency: string
  institution: string | null
  symbol: string | null
  account_last4: string | null
  quantity: number | null
  fees: number | null
  current_unit_price: number | null
  current_value: number | null
  fx_rate: number | null
  valuation_source: ValuationSource
  valued_at: string | null
  valuation_note: string | null
  interest_rate: number | null
  maturity_date: string | null
  extra: Record<string, unknown>
  qr?: AssetQrCode | null
}

export interface AssetQrCode {
  id: number
  qr_token: string
  status: 'active' | 'revoked'
  generated_at: string
  revoked_at: string | null
}

export interface Loan {
  id: string
  asset_id: string
  employee_id: string
  loan_date: string
  due_date: string | null
  return_date: string | null
  status: LoanStatus
  workflow_status?: LoanWorkflowStatus
  condition_out: AssetCondition | null
  condition_in: AssetCondition | null
  notes: string | null
  created_by: string | null
  created_at: string
}

export interface Maintenance {
  id: string
  asset_id: string
  title: string
  description: string | null
  maintenance_number?: string | null
  maintenance_type?: MaintenanceType | null
  priority?: MaintenancePriority
  expected_completion_date?: string | null
  notes?: string | null
  initial_inspection?: string | null
  diagnosis?: string | null
  repair_actions?: string | null
  final_condition?: AssetCondition | null
  final_condition_confirmed_by?: string | null
  final_condition_confirmed_at?: string | null
  replacement_components?: string | null
  spare_parts?: string | null
  work_duration_minutes?: number | null
  completion_notes?: string | null
  department?: string | null
  recurrence_end_date?: string | null
  recurrence_parent_id?: string | null
  loan_id?: string | null
  work_status?: MaintenanceWorkStatus
  scheduled_date: string
  completed_date: string | null
  interval_days: number | null
  cost: number
  status: MaintenanceStatus
  performed_by: string | null
  responsible_employee_id: string | null
  created_by: string | null
  created_at: string
}

export interface AuditLog {
  id: string
  asset_id: string | null
  entity_type: string
  entity_id: string
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  changed_by: string | null
  created_at: string
}

export const CONDITION_LABEL: Record<AssetCondition, string> = {
  baik: 'Baik',
  rusak_ringan: 'Rusak Ringan',
  rusak_berat: 'Rusak Berat',
  hilang: 'Hilang',
}
export const STATUS_LABEL: Record<AssetStatus, string> = {
  aktif: 'Aktif',
  dipinjam: 'Dipinjam',
  perawatan: 'Perawatan',
  dihapus: 'Dihapus',
}
export const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Admin',
  staff: 'Staf',
  viewer: 'Viewer',
}
