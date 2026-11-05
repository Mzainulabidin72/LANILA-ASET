import { Link } from 'react-router-dom'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { useTheme } from '@/contexts/ThemeContext'
import { conditionBreakdown, type Condition, type DashAsset } from '@/lib/dashboard'
import { CONDITION_LABEL } from '@/types/database'

const COLOR: Record<Condition, string> = { baik: '#16a34a', rusak_ringan: '#f59e0b', rusak_berat: '#dc2626', hilang: '#64748b' }

/** Sebaran kondisi aset dari data nyata. Baris legenda membuka daftar aset yang sudah terfilter. */
export default function ConditionOverview({ assets }: { assets: DashAsset[] }) {
  const { theme } = useTheme()
  const { total, slices } = conditionBreakdown(assets)
  const dark = theme === 'dark'
  const data = slices.filter((s) => s.count > 0)

  return (
    <section className="card p-4" aria-label="Kondisi Aset">
      <h2 className="mb-3 text-sm font-semibold">Kondisi Aset</h2>
      <div className="grid items-center gap-4 sm:grid-cols-2">
        <div className="relative mx-auto h-48 w-full max-w-[220px]" role="img" aria-label={`Sebaran kondisi dari ${total} aset: ${slices.map((s) => `${CONDITION_LABEL[s.key]} ${s.count}`).join(', ')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="count" nameKey="key" innerRadius="64%" outerRadius="92%" paddingAngle={data.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
                {data.map((s) => <Cell key={s.key} fill={COLOR[s.key]} />)}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: dark ? '#1e293b' : '#fff', border: `1px solid ${dark ? '#334155' : '#e2e8f0'}`, borderRadius: 12, fontSize: 12, color: dark ? '#f1f5f9' : '#0f172a' }}
                formatter={(v: number, _n, item) => [`${v} aset`, CONDITION_LABEL[(item?.payload as { key: Condition }).key]]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-bold tabular-nums">{total}</span>
            <span className="text-xs text-slate-600 dark:text-slate-400">total aset</span>
          </div>
        </div>
        <ul className="space-y-1.5">
          {slices.map((s) => (
            <li key={s.key}>
              <Link to={`/assets?grp=inventory&cond=${s.key}`} className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/60" aria-label={`${CONDITION_LABEL[s.key]}: ${s.count} aset (${s.pct.toFixed(1)}%). Buka daftar.`}>
                <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: COLOR[s.key] }} aria-hidden="true" />
                <span className="min-w-0 flex-1">{CONDITION_LABEL[s.key]}</span>
                <span className="font-semibold tabular-nums">{s.count}</span>
                <span className="w-14 text-right text-xs tabular-nums text-slate-600 dark:text-slate-400">{s.pct.toFixed(1)}%</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
