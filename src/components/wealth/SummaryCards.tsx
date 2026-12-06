import type { ReactNode } from 'react'
import { Archive, Boxes, CheckCircle2, Coins, HandCoins, Scale, TrendingUp, Wrench } from 'lucide-react'
import Money from '@/components/ui/Money'
import { Skeleton } from '@/components/ui/Skeleton'
import type { PortfolioSummary } from '@/lib/wealth/calc'
import { formatPercent } from '@/lib/wealth/format'

interface Props {
  summary: PortfolioSummary
  totalAssets: number
  activeAssets: number
  inactiveAssets: number
  maintenanceAssets: number
  borrowedAssets: number
  loading?: boolean
}

function Card({ icon: Icon, label, children, note, loading, tone = 'brand' }: { icon: typeof Boxes; label: string; children: ReactNode; note?: string; loading?: boolean; tone?: 'brand' | 'green' | 'amber' | 'violet' | 'slate' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300',
    green: 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300',
    amber: 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    violet: 'bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  }
  return (
    <div className="card min-w-0 p-4 transition-shadow hover:shadow-md motion-reduce:transition-none">
      <div className="mb-2 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
        <span className={`rounded-lg p-1.5 ${tones[tone]}`}><Icon size={16} aria-hidden="true" /></span>
        {label}
      </div>
      {loading ? <Skeleton className="h-8 w-32" /> : <div className="truncate text-xl font-bold lg:text-2xl">{children}</div>}
      {note && !loading && <p className="mt-1.5 text-xs leading-snug text-slate-600 dark:text-slate-400">{note}</p>}
    </div>
  )
}

export default function SummaryCards({ summary: s, loading, totalAssets, activeAssets, inactiveAssets, maintenanceAssets, borrowedAssets }: Props) {
  const gainTone = s.gainAssetCount === 0 ? '' : s.gainIdr >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'
  const valueNote = [
    s.estimatedCount > 0 ? `${s.estimatedCount} aset masih perkiraan dari harga perolehan.` : '',
    s.excludedCount > 0 ? `${s.excludedCount} aset belum bernilai atau belum berkurs, tidak ikut total.` : '',
  ].filter(Boolean).join(' ')

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Card icon={Coins} label="Total Nilai Aset" loading={loading} note={valueNote || 'Perkiraan nilai seluruh aset aktif (IDR).'}>
        <Money value={s.totalValueIdr} />
      </Card>
      <Card icon={Scale} label="Total Harga Perolehan" loading={loading} note="Kas tidak punya harga perolehan.">
        <Money value={s.totalCostIdr} />
      </Card>
      <Card
        icon={TrendingUp}
        label="Untung/Rugi Belum Terealisasi"
        loading={loading}
        note={s.gainAssetCount > 0 ? `Dari ${s.gainAssetCount} aset investasi dengan harga terkini.` : 'Muncul setelah harga terkini saham, reksa dana, kripto, atau emas diisi.'}
      >
        {s.gainAssetCount > 0 ? (
          <span className={gainTone}>
            <Money value={s.gainIdr} signed /> <span className="text-sm font-semibold">({formatPercent(s.gainPct)})</span>
          </span>
        ) : '—'}
      </Card>
      <Card icon={Boxes} label="Total Aset" loading={loading} note="Termasuk aset yang diarsipkan.">
        {loading ? null : totalAssets}
      </Card>
      <Card icon={CheckCircle2} label="Aset Aktif" loading={loading} tone="green" note="Status aktif dan siap digunakan.">
        {activeAssets}
      </Card>
      <Card icon={Archive} label="Aset Tidak Aktif" loading={loading} tone="slate" note="Aset yang telah diarsipkan.">
        {inactiveAssets}
      </Card>
      <Card icon={Wrench} label="Dalam Perawatan" loading={loading} tone="amber" note="Aset dengan status perawatan.">
        {maintenanceAssets}
      </Card>
      <Card icon={HandCoins} label="Sedang Dipinjam" loading={loading} tone="violet" note="Aset yang sedang dipinjamkan.">
        {borrowedAssets}
      </Card>
    </div>
  )
}
