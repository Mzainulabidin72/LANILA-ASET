import Money from '@/components/ui/Money'
import { acquisitionInfo, type DashAsset } from '@/lib/dashboard'

/** Total harga perolehan aset inventaris (bukan nilai buku: penyusutan belum diterapkan). */
export default function AssetValueInfo({ assets }: { assets: DashAsset[] }) {
  const info = acquisitionInfo(assets)
  return (
    <section className="card p-4" aria-label="Informasi Nilai Aset">
      <h2 className="mb-3 text-sm font-semibold">Informasi Nilai Aset</h2>
      <p className="text-xs text-slate-600 dark:text-slate-400">Total Harga Perolehan</p>
      <p className="mt-0.5 text-2xl font-bold"><Money value={info.total} /></p>
      <ul className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
        <li>Dihitung dari {info.counted} aset yang memiliki harga perolehan.</li>
        {info.missing > 0 && <li>{info.missing} aset belum memiliki harga perolehan dan tidak dihitung.</li>}
        {info.foreign > 0 && <li>{info.foreign} aset berharga mata uang asing tidak dijumlahkan.</li>}
        <li>Ini harga perolehan, bukan nilai buku. Penyusutan belum diterapkan.</li>
      </ul>
    </section>
  )
}
