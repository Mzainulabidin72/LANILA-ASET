import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Printer, RefreshCw, Search, ShieldX, QrCode } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { isPhysical } from '@/types/wealth'
import type { AssetQrCode } from '@/types/database'
import PrintLabelsModal, { type QrLabelAsset } from '@/components/assets/PrintLabelsModal'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'

interface QrAssetRow {
  id: string
  asset_code: string
  name: string
  asset_class: string
  status: string
  category: { name: string } | null
  location: { name: string } | null
  qr: AssetQrCode | AssetQrCode[] | null
}

export default function QrManagementPage() {
  const toast = useToast()
  const [rows, setRows] = useState<QrAssetRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'missing' | 'revoked'>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [printOpen, setPrintOpen] = useState(false)
  const [actionAsset, setActionAsset] = useState<QrAssetRow | null>(null)
  const [action, setAction] = useState<'regenerate' | 'revoke' | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    const { data, error: fetchError } = await supabase
      .from('aset_assets')
      .select('id, asset_code, name, asset_class, status, category:aset_categories(name), location:aset_locations(name), qr:aset_qr_codes(id, qr_token, status, generated_at, revoked_at)')
      .neq('status', 'dihapus')
      .order('name')
    if (fetchError) setError('Daftar QR gagal dimuat.')
    setRows(((data ?? []) as unknown as QrAssetRow[]).filter((row) => isPhysical(row.asset_class)))
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  const qrOf = (row: QrAssetRow) => Array.isArray(row.qr) ? row.qr[0] : row.qr
  const qrStatus = (row: QrAssetRow) => qrOf(row)?.status ?? 'missing'

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return rows.filter((row) => {
      const matchesSearch = !term || [row.asset_code, row.name, row.category?.name, row.location?.name].some((v) => v?.toLowerCase().includes(term))
      return matchesSearch && (status === 'all' || qrStatus(row) === status)
    })
  }, [rows, search, status])

  const stats = useMemo(() => ({
    total: rows.length,
    active: rows.filter((row) => qrStatus(row) === 'active').length,
    missing: rows.filter((row) => qrStatus(row) === 'missing').length,
    revoked: rows.filter((row) => qrStatus(row) === 'revoked').length,
  }), [rows])

  const toggleSelected = (id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const printAssets: QrLabelAsset[] = filtered
    .filter((row) => selected.has(row.id))
    .map((row) => {
      const qr = qrOf(row)
      return {
        assetId: row.id,
        qrToken: qr?.status === 'active' ? qr.qr_token : undefined,
        code: row.asset_code,
        name: row.name,
        category: row.category?.name,
        location: row.location?.name,
      }
    })

  const runAction = async () => {
    if (!actionAsset || !action) return
    setBusy(true)
    try {
      const rpc = action === 'regenerate' ? 'aset_regenerate_qr' : 'aset_revoke_qr'
      const { error: rpcError } = await supabase.rpc(rpc, { p_asset_id: actionAsset.id })
      if (rpcError) throw rpcError
      toast.success(action === 'regenerate' ? 'QR berhasil dibuat ulang.' : 'QR berhasil dicabut.')
      setAction(null)
      setActionAsset(null)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Tindakan QR gagal.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Kelola QR Aset</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">Kelola status, cetak label, dan regenerasi identitas QR aset.</p>
        </div>
        <Link to="/scan" className="btn-primary"><QrCode size={18} /> Buka Scanner</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Total QR', stats.total, 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'],
          ['Aktif', stats.active, 'bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-300'],
          ['Belum Ada', stats.missing, 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'],
          ['Dicabut', stats.revoked, 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'],
        ].map(([label, value, classes]) => (
          <div key={String(label)} className={`card p-4 ${classes}`}>
            <p className="text-xs font-semibold">{label}</p>
            <p className="mt-1 text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <div className="card space-y-3 p-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input className="input !pl-10" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari aset atau kode" />
          </div>
          <select className="input max-w-[170px]" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="all">Semua status</option>
            <option value="active">Aktif</option>
            <option value="missing">Belum ada</option>
            <option value="revoked">Dicabut</option>
          </select>
        </div>
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{selected.size} dipilih</span>
            <button className="btn-primary" onClick={() => setPrintOpen(true)}><Printer size={18} /> Cetak Label Terpilih</button>
            <button className="btn-secondary" onClick={() => setSelected(new Set())}>Batal pilih</button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="card p-6 text-center text-sm text-slate-500">Memuat QR aset…</div>
      ) : error ? (
        <div className="card p-6 text-center"><p className="text-sm text-red-700 dark:text-red-300">{error}</p><button className="btn-secondary mt-3" onClick={() => void load()}>Coba lagi</button></div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs uppercase text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="p-3"><span className="sr-only">Pilih</span></th>
                <th className="p-3">Aset</th>
                <th className="p-3">Lokasi</th>
                <th className="p-3">Status QR</th>
                <th className="p-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((row) => {
                const current = qrStatus(row)
                return (
                  <tr key={row.id} className="align-middle">
                    <td className="p-3"><input type="checkbox" checked={selected.has(row.id)} onChange={() => toggleSelected(row.id)} aria-label={`Pilih ${row.name}`} /></td>
                    <td className="p-3">
                      <Link to={`/assets/${row.id}`} className="font-semibold hover:underline">{row.name}</Link>
                      <p className="font-mono text-xs text-slate-500">{row.asset_code}</p>
                    </td>
                    <td className="p-3 text-xs text-slate-600 dark:text-slate-400">{row.location?.name ?? '-'}</td>
                    <td className="p-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        current === 'active' ? 'bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-300'
                          : current === 'revoked' ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                            : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}>{current === 'active' ? 'Aktif' : current === 'revoked' ? 'Dicabut' : 'Belum ada'}</span>
                    </td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <button className="btn-secondary !min-h-[36px] !px-3" onClick={() => { setActionAsset(row); setAction('regenerate') }}><RefreshCw size={14} /> {current === 'missing' ? 'Buat' : 'Ulang'}</button>
                        {current === 'active' && <button className="btn-secondary !min-h-[36px] !px-3 text-red-700 dark:text-red-400" onClick={() => { setActionAsset(row); setAction('revoke') }}><ShieldX size={14} /> Cabut</button>}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {filtered.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-sm text-slate-500">Tidak ada aset QR yang cocok.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <PrintLabelsModal open={printOpen} onClose={() => setPrintOpen(false)} assets={printAssets} />
      <ConfirmDialog
        open={!!action && !!actionAsset}
        danger={action === 'revoke'}
        title={action === 'revoke' ? 'Cabut QR aset?' : 'Buat ulang QR aset?'}
        message={action === 'revoke' ? 'QR lama akan berhenti berlaku.' : 'QR lama akan diganti dan label lama tidak berlaku.'}
        confirmLabel={action === 'revoke' ? 'Cabut' : 'Buat ulang'}
        loading={busy}
        onConfirm={runAction}
        onClose={() => { setAction(null); setActionAsset(null) }}
      />
    </div>
  )
}
