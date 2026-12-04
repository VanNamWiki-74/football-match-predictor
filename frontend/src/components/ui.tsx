import type { ReactNode } from 'react'
import type { CompareRow, Result, TeamRef } from '../types'
import { RESULT_VI } from '../lib'

export function Crest({ team, size = 26 }: { team: TeamRef; size?: number }) {
  if (team.logo) return <img src={team.logo} alt="" width={size} height={size} className="shrink-0 object-contain" style={{ width: size, height: size }} />
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-white/15 font-bold text-white"
      style={{ width: size, height: size, fontSize: Math.max(7, size * 0.33), background: team.color ?? '#3B4A6B' }}
    >
      {team.short}
    </span>
  )
}

export function Card({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`card ${className}`}>{children}</section>
}

export function CardTitle({ title, right, sub }: { title: string; right?: ReactNode; sub?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <h2 className="h2">{title}</h2>
        {sub && <p className="sub mt-1">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

/** 1-X-2 probability bar. White = home, grey = draw, light grey = away (differ in lightness, not hue). */
export function ProbBar({ p, height = 6, labels = false }: { p: { p_home: number; p_draw: number; p_away: number }; height?: number; labels?: boolean }) {
  const h = Math.round(p.p_home * 100), d = Math.round(p.p_draw * 100), a = Math.round(p.p_away * 100)
  return (
    <div>
      {labels && (
        <div className="mb-1.5 flex justify-between text-[11px] text-muted">
          <span>1 · {h}%</span><span>X · {d}%</span><span>2 · {a}%</span>
        </div>
      )}
      <div className="flex gap-0.5 overflow-hidden rounded" style={{ height }} role="img" aria-label={`Chủ nhà ${h}%, hoà ${d}%, khách ${a}%`}>
        <span style={{ flex: h, background: '#fff' }} />
        <span style={{ flex: d, background: '#737373' }} />
        <span style={{ flex: a, background: '#A3A3A3' }} />
      </div>
    </div>
  )
}

const FORM_STYLE: Record<Result, string> = {
  W: 'bg-white text-bg',
  D: 'bg-[#525252] text-white',
  L: 'border border-[#525252] text-muted',
}

export function FormChip({ r, size = 22 }: { r: Result; size?: number }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-[5px] text-[11px] font-bold ${FORM_STYLE[r]}`} style={{ width: size, height: size }}>
      {RESULT_VI[r]}
    </span>
  )
}

export function FormRow({ results }: { results: Result[] }) {
  return (
    <span className="flex gap-1" aria-label={`Phong độ: ${results.map((r) => RESULT_VI[r]).join(' ')}`}>
      {results.map((r, i) => <FormChip key={i} r={r} />)}
    </span>
  )
}

/** Two-sided comparison bars (home left, away right). */
export function CompareBars({ rows, homeLabel, awayLabel }: { rows: CompareRow[]; homeLabel: string; awayLabel: string }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-xs font-bold uppercase text-muted"><span>{homeLabel}</span><span>{awayLabel}</span></div>
      {rows.map((r) => {
        const hv = r.home_value ?? 0, av = r.away_value ?? 0
        const max = Math.max(hv, av) || 1
        return (
          <div key={r.key} className="border-t border-line py-2.5">
            <div className="mb-1.5 flex justify-between text-[13px]"><strong>{r.home ?? '–'}</strong><span className="text-muted">{r.label}</span><strong>{r.away ?? '–'}</strong></div>
            <div className="flex h-1.5 gap-1">
              <div className="flex flex-1 justify-end rounded bg-bg"><span className="block h-full rounded bg-white" style={{ width: `${(hv / max) * 100}%` }} /></div>
              <div className="flex-1 rounded bg-bg"><span className="block h-full rounded bg-[#A3A3A3]" style={{ width: `${(av / max) * 100}%` }} /></div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function Loading() {
  return <div className="card p-10 text-center text-muted">Đang tải…</div>
}

export function ErrorBox({ error }: { error: unknown }) {
  return <div className="card p-10 text-center text-muted">Không tải được dữ liệu ({String((error as Error)?.message ?? error)}). Kiểm tra backend đã chạy chưa.</div>
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-lg border border-line bg-bg p-3">
      <p className="sub">{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold">{value}</p>
      {sub && <p className="sub mt-0.5">{sub}</p>}
    </div>
  )
}
