import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addDaysISO, todayISO } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import type { AssetWithRefs } from '@/hooks/useAssets'
import { dashboardDateRange, isInventory, type DashboardRange } from '@/lib/dashboard'
import ConditionOverview from '@/components/dashboard/ConditionOverview'
import { useTheme } from '@/contexts/ThemeContext'

const COLORS = ['#0e7490', '#14b8a6', '#6366f1', '#f59e0b', '#ec4899', '#22c55e', '#8b5cf6', '#64748b']

function monthLabel(key: string) {
  const [year, month] = key.split('-').map(Number)
  return new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit' }).format(new Date(year, month - 1, 1))
}

function cardTip(dark: boolean) {
  return {
    backgroundColor: dark ? '#1e293b' : '#fff',
    border: `1px solid ${dark ? '#334155' : '#e2e8f0'}`,
    borderRadius: 12,
    color: dark ? '#f1f5f9' : '#0f172a',
    fontSize: 12,
  }
}

export default function AssetAnalytics({ assets }: { assets: AssetWithRefs[] }) {
  const { theme } = useTheme()
  const dark = theme === 'dark'
  const today = todayISO()
  const [range, setRange] = useState<DashboardRange>('30')
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [customFrom, setCustomFrom] = useState(() => addDaysISO(today, -29))
  const [customTo, setCustomTo] = useState(today)
  const inventory = useMemo(() => assets.filter(isInventory), [assets])

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(preference.matches)
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  const bounds = useMemo(() => {
    return dashboardDateRange(range, today, customFrom, customTo)
  }, [range, customFrom, customTo, today])
  const validRange = !!bounds.from && !!bounds.to && bounds.from <= bounds.to

  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    inventory.forEach((asset) => {
      const name = asset.category?.name || 'Tanpa kategori'
      counts.set(name, (counts.get(name) ?? 0) + 1)
    })
    return [...counts.entries()].map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'id'))
  }, [inventory])

  const locations = useMemo(() => {
    const counts = new Map<string, number>()
    inventory.forEach((asset) => {
      const name = asset.location?.name || 'Tanpa lokasi'
      counts.set(name, (counts.get(name) ?? 0) + 1)
    })
    return [...counts.entries()].map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'id'))
  }, [inventory])

  const acquisitions = useMemo(() => {
    if (!validRange) return []
    const counts = new Map<string, number>()
    inventory.forEach((asset) => {
      const date = asset.acquisition_date
      if (date && date >= bounds.from && date <= bounds.to) {
        const key = date.slice(0, 7)
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    })
    const keys: string[] = []
    const [startYear, startMonth] = bounds.from.slice(0, 7).split('-').map(Number)
    const [endYear, endMonth] = bounds.to.slice(0, 7).split('-').map(Number)
    for (let year = startYear, month = startMonth; year < endYear || (year === endYear && month <= endMonth);) {
      keys.push(`${year}-${String(month).padStart(2, '0')}`)
      month++
      if (month > 12) { month = 1; year++ }
    }
    return keys.map((key) => ({ name: monthLabel(key), value: counts.get(key) ?? 0 }))
  }, [inventory, bounds, validRange])

  const acquiredInRange = acquisitions.reduce((sum, item) => sum + item.value, 0)
  const chartStyle = cardTip(dark)
  const tickColor = dark ? '#cbd5e1' : '#475569'

  return (
    <section aria-labelledby="asset-analytics-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="asset-analytics-heading" className="text-lg font-semibold">Analitik Aset</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">Distribusi adalah snapshot inventaris saat ini; rentang tanggal hanya memengaruhi akuisisi.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Rentang tanggal akuisisi">
          {([
            ['today', 'Hari ini'], ['7', '7 hari'], ['30', '30 hari'], ['90', '90 hari'], ['custom', 'Kustom'],
          ] as [DashboardRange, string][]).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setRange(key)}
              aria-pressed={range === key}
              className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-medium transition motion-reduce:transition-none ${range === key
                ? 'border-brand-700 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-200'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {range === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            Dari <input aria-label="Tanggal mulai" type="date" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} className="input !min-h-9 !w-auto !py-1" />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            Sampai <input aria-label="Tanggal akhir" type="date" value={customTo} min={customFrom || undefined} max={today} onChange={(e) => setCustomTo(e.target.value)} className="input !min-h-9 !w-auto !py-1" />
          </label>
          {!validRange && <p role="alert" className="text-xs text-red-700 dark:text-red-300">Pilih rentang tanggal yang valid.</p>}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card dashboard-enter p-4" aria-label="Distribusi kategori aset">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Distribusi Kategori</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">{inventory.length} aset · snapshot saat ini</p>
            </div>
          </div>
          {categories.length === 0 ? <p className="flex h-56 items-center justify-center text-sm text-slate-500">Belum ada data</p> : (
            <div className="grid items-center gap-3 sm:grid-cols-[minmax(150px,1fr)_minmax(0,1.2fr)]">
              <div className="h-52 min-w-0" role="img" aria-label={`Kategori aset: ${categories.map((c) => `${c.name} ${c.value}`).join(', ')}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categories} dataKey="value" nameKey="name" innerRadius="56%" outerRadius="84%" paddingAngle={categories.length > 1 ? 2 : 0} stroke="none" isAnimationActive={!reducedMotion}>
                      {categories.map((item, index) => <Cell key={item.name} fill={COLORS[index % COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={chartStyle} formatter={(value: number, name: string) => [`${value} aset`, name]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="max-h-52 space-y-1 overflow-y-auto">
                {categories.map((item, index) => (
                  <li key={item.name} className="flex min-h-8 items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: COLORS[index % COLORS.length] }} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="font-semibold tabular-nums">{item.value}</span>
                    <span className="w-12 text-right tabular-nums text-slate-500">{inventory.length ? `${(item.value / inventory.length * 100).toFixed(0)}%` : '0%'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <ConditionOverview assets={inventory} />

        <section className="card dashboard-enter p-4" aria-label="Distribusi aset berdasarkan lokasi">
          <div className="mb-2">
            <h3 className="text-sm font-semibold">Aset per Lokasi</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">Snapshot saat ini · {locations.length} lokasi</p>
          </div>
          {locations.length === 0 ? <p className="flex h-56 items-center justify-center text-sm text-slate-500">Belum ada data</p> : (
            <>
              <div className="h-56 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={locations.slice(0, 8)} layout="vertical" margin={{ left: 0, right: 12, top: 4, bottom: 4 }}>
                    <XAxis type="number" allowDecimals={false} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={104} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(value: string) => value.length > 16 ? `${value.slice(0, 15)}…` : value} />
                    <Tooltip contentStyle={chartStyle} cursor={{ fill: 'rgba(100,116,139,0.1)' }} formatter={(value: number) => [`${value} aset`, 'Jumlah']} />
                    <Bar dataKey="value" fill="#0e7490" radius={[0, 6, 6, 0]} barSize={18} isAnimationActive={!reducedMotion} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {locations.length > 8 && <p className="mt-1 text-right text-xs text-slate-500">Menampilkan 8 dari {locations.length} lokasi.</p>}
            </>
          )}
        </section>

        <section className="card dashboard-enter p-4" aria-label="Akuisisi aset bulanan">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Akuisisi Aset Bulanan</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">{validRange ? `${formatDate(bounds.from)} – ${formatDate(bounds.to)} · ${acquiredInRange} aset` : 'Rentang tanggal tidak valid'}</p>
            </div>
          </div>
          {!validRange || acquisitions.length === 0 ? <p className="flex h-56 items-center justify-center text-sm text-slate-500">Belum ada data pada rentang ini.</p> : (
            <div className="h-56 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={acquisitions} margin={{ left: 0, right: 12, top: 8, bottom: 4 }}>
                  <XAxis dataKey="name" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={20} />
                  <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={30} />
                  <Tooltip contentStyle={chartStyle} formatter={(value: number) => [`${value} aset`, 'Akuisisi']} />
                  <Line type="monotone" dataKey="value" stroke="#0e7490" strokeWidth={2.5} dot={{ r: 3, fill: '#0e7490' }} activeDot={{ r: 5 }} isAnimationActive={!reducedMotion} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Berdasarkan tanggal perolehan aset; total inventaris di atas tidak berubah oleh filter.</p>
        </section>
      </div>
    </section>
  )
}
