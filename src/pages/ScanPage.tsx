import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Html5Qrcode } from 'html5-qrcode'
import { Camera, CameraOff, Flashlight, Search, Square, RotateCcw, PackageCheck, AlertTriangle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { parseQrInput } from '@/lib/qr'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/contexts/AuthContext'

const READER_ID = 'qr-reader'

interface ScanResult {
  ok: boolean
  reason?: string
  id?: string
  asset_code?: string
  name?: string
  condition?: string
  status?: string
  category?: string | null
  location?: string | null
}

export default function ScanPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const toast = useToast()
  const { can } = useAuth()
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const busy = useRef(false)
  const [scannerState, setScannerState] = useState<'starting' | 'scanning' | 'stopped' | 'error'>('starting')
  const [errorText, setErrorText] = useState('')
  const [manual, setManual] = useState('')
  const [looking, setLooking] = useState(false)
  const [torch, setTorch] = useState(false)
  const [torchAvailable, setTorchAvailable] = useState(false)
  const [result, setResult] = useState<ScanResult | null>(null)
  const [recent, setRecent] = useState<Array<{ id: number; asset_id: string | null; result: string; action_performed: string | null; scanned_at: string }>>([])

  const stopScanner = async () => {
    const scanner = scannerRef.current
    if (!scanner) return
    try {
      if ((scanner as unknown as { isScanning?: boolean }).isScanning) await scanner.stop()
      scanner.clear()
    } catch {
      // Scanner sudah berhenti atau komponen sedang dilepas.
    }
  }

  const loadRecent = async () => {
    const { data, error } = await supabase
      .from('aset_qr_scans')
      .select('id, asset_id, result, action_performed, scanned_at')
      .order('scanned_at', { ascending: false })
      .limit(8)
    if (!error) setRecent((data ?? []) as typeof recent)
  }

  const startScanner = async () => {
    await stopScanner()
    setResult(null)
    setErrorText('')
    setScannerState('starting')
    try {
      if (!window.isSecureContext && location.hostname !== 'localhost') {
        throw new Error('SECURE_CONTEXT_REQUIRED')
      }
      const scanner = new Html5Qrcode(READER_ID)
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
        (decoded) => { void resolve(decoded) },
        () => { /* frame tanpa QR: abaikan */ },
      )
      setScannerState('scanning')
      try {
        const capabilities = (scanner as unknown as {
          getRunningTrackCapabilities?: () => { torch?: boolean }
        }).getRunningTrackCapabilities?.()
        setTorchAvailable(Boolean(capabilities?.torch))
      } catch {
        setTorchAvailable(false)
      }
    } catch (e) {
      const msg = String(e)
      setErrorText(
        msg.includes('SECURE_CONTEXT_REQUIRED')
          ? 'Kamera memerlukan HTTPS (atau localhost). Pada perangkat nyata, buka situs melalui HTTPS.'
          : /permission|denied|notallowed/i.test(msg)
            ? 'Izin kamera ditolak. Aktifkan izin kamera untuk situs ini di pengaturan browser.'
            : 'Kamera tidak tersedia atau tidak dapat dibuka. Gunakan input manual sebagai fallback.',
      )
      setScannerState('error')
    }
  }

  const toggleTorch = async () => {
    const scanner = scannerRef.current
    if (!scanner || !torchAvailable) return
    try {
      await (scanner as unknown as {
        applyVideoConstraints: (constraints: MediaTrackConstraints) => Promise<void>
      }).applyVideoConstraints({ advanced: [{ torch: !torch } as unknown as MediaTrackConstraintSet] })
      setTorch((v) => !v)
    } catch {
      toast.error('Lampu kamera tidak dapat diaktifkan.')
    }
  }

  const resolve = async (raw: string) => {
    if (busy.current) return
    busy.current = true
    setLooking(true)
    setResult(null)
    try {
      const parsed = parseQrInput(raw)
      if (!parsed) throw new Error('Input kosong')
      const { data, error } = parsed.kind === 'qr'
        ? await supabase.rpc('aset_resolve_qr', { p_qr_token: parsed.token })
        : await supabase.rpc('aset_resolve_asset_code', { p_asset_code: parsed.code })
      if (error) throw error
      const next = data as ScanResult
      setResult(next)
      await loadRecent()
      if (next.ok && next.id) {
        toast.success(`Aset ditemukan: ${next.asset_code ?? next.name}`)
        await stopScanner()
        await supabase.rpc('aset_record_qr_action', { p_asset_id: next.id, p_action: 'view_detail' })
        window.setTimeout(() => navigate(`/assets/${next.id}`), 900)
      } else {
        const message = next.reason === 'revoked'
          ? 'QR ini telah dicabut.'
          : next.reason === 'unauthorized'
            ? 'Anda tidak memiliki izin untuk membuka aset ini.'
            : 'QR atau kode aset tidak ditemukan.'
        toast.error(message)
      }
    } catch {
      setResult({ ok: false, reason: 'error' })
      toast.error('Gagal memvalidasi QR. Periksa koneksi dan coba lagi.')
    } finally {
      setLooking(false)
      window.setTimeout(() => { busy.current = false }, 2500)
    }
  }

  useEffect(() => {
    void loadRecent()
    const token = params.get('qr')
    if (token) {
      void resolve(token)
    } else {
      const timer = window.setTimeout(() => { void startScanner() }, 150)
      return () => {
        window.clearTimeout(timer)
        busy.current = false
        void stopScanner()
      }
    }
    return () => { busy.current = false; void stopScanner() }
    // Scanner dimulai sekali; perubahan hasil scan tidak boleh memulai ulang stream.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const resultLabel = result?.reason === 'revoked'
    ? 'QR Dicabut'
    : result?.reason === 'unauthorized'
      ? 'Akses Ditolak'
      : result?.reason === 'invalid'
        ? 'QR Tidak Valid'
        : 'QR Tidak Ditemukan'

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Scan QR Aset</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">Arahkan kamera ke label QR aset. Gunakan input manual jika kamera tidak tersedia.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(240px,.75fr)]">
        <div className="space-y-3">
          <div className="card overflow-hidden">
            <div id={READER_ID} className="w-full bg-slate-950" style={{ minHeight: scannerState === 'error' ? 0 : 300 }} />
            {scannerState === 'starting' && (
              <div className="p-5 text-center text-sm text-slate-600 dark:text-slate-400">
                <Camera className="mx-auto mb-2" size={28} />
                Membuka kamera… izinkan akses jika diminta.
              </div>
            )}
            {scannerState === 'error' && (
              <div className="flex flex-col items-center gap-2 p-6 text-center">
                <CameraOff size={32} className="text-slate-600 dark:text-slate-400" />
                <p className="text-sm text-slate-300">{errorText}</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {scannerState === 'scanning'
              ? <button className="btn-secondary" onClick={() => { void stopScanner(); setScannerState('stopped') }}><Square size={17} /> Hentikan</button>
              : <button className="btn-primary" onClick={() => { void startScanner() }}><RotateCcw size={17} /> Mulai Scan</button>}
            {torchAvailable && (
              <button className={`btn-secondary ${torch ? 'border-amber-400' : ''}`} onClick={() => { void toggleTorch() }}>
                <Flashlight size={17} /> {torch ? 'Matikan Lampu' : 'Lampu'}
              </button>
            )}
          </div>

          <form className="card space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) void resolve(manual) }}>
            <label htmlFor="manual" className="label">Kode aset atau identifier QR</label>
            <div className="flex gap-2">
              <input
                id="manual"
                className="input font-mono"
                placeholder="LAN-2026-00001 atau URL QR"
                value={manual}
                onChange={(e) => setManual(e.target.value)}
              />
              <button type="submit" className="btn-primary shrink-0" disabled={looking || !manual.trim()} aria-label="Cari aset">
                <Search size={18} />
              </button>
            </div>
          </form>
        </div>

        <aside className="space-y-3">
          {result && (
            <section className={`card p-4 ${result.ok ? 'border-green-300 dark:border-green-800' : 'border-red-300 dark:border-red-900'}`} aria-live="polite">
              {result.ok ? (
                <>
                  <div className="flex items-center gap-2 text-green-700 dark:text-green-300"><PackageCheck size={20} /><h2 className="font-semibold">Aset Ditemukan</h2></div>
                  <p className="mt-3 font-semibold">{result.name}</p>
                  <p className="mt-1 font-mono text-sm">{result.asset_code}</p>
                  <dl className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {result.category && <div className="flex justify-between gap-2"><dt>Kategori</dt><dd className="text-right">{result.category}</dd></div>}
                    {result.location && <div className="flex justify-between gap-2"><dt>Lokasi</dt><dd className="text-right">{result.location}</dd></div>}
                    {result.status && <div className="flex justify-between gap-2"><dt>Status</dt><dd className="text-right">{result.status}</dd></div>}
                    {result.condition && <div className="flex justify-between gap-2"><dt>Kondisi</dt><dd className="text-right">{result.condition}</dd></div>}
                  </dl>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-red-700 dark:text-red-300"><AlertTriangle size={20} /><h2 className="font-semibold">{resultLabel}</h2></div>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Arahkan ulang kamera atau periksa kode aset.</p>
                </>
              )}
            </section>
          )}

          <section className="card p-4">
            <h2 className="mb-3 text-sm font-semibold">Riwayat Scan Terakhir</h2>
            {recent.length === 0
              ? <p className="text-sm text-slate-600 dark:text-slate-400">Belum ada riwayat scan.</p>
              : <ul className="space-y-2">
                  {recent.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3 text-xs">
                      <span className={item.result === 'success' ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}>
                        {item.result === 'success' ? 'Berhasil' : item.result === 'revoked' ? 'Dicabut' : item.result === 'unauthorized' ? 'Ditolak' : 'Gagal'}
                      </span>
                      <time className="text-slate-500">{new Date(item.scanned_at).toLocaleString('id-ID')}</time>
                    </li>
                  ))}
                </ul>}
          </section>

          {can('admin', 'staff') && <Link to="/qr" className="btn-secondary w-full">Kelola QR Aset</Link>}
        </aside>
      </div>
    </div>
  )
}
