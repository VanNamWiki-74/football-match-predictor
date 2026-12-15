import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, type LucideIcon } from 'lucide-react'
import type { CompareRow, LeagueRef, MatchSummary, Result, TeamRef } from '../types'
import { RESULT_VI, statusLabel } from '../lib'

export function Crest({ team, size = 24 }: { team: TeamRef; size?: number }) {
  if (team.logo) {
    return <img src={team.logo} alt="" width={size} height={size} loading="lazy" className="shrink-0 object-contain" style={{ width: size, height: size }} />
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-field-line bg-hover font-bold text-chip"
      style={{ width: size, height: size, fontSize: Math.max(7, size * 0.3) }}
    >
      {team.short}
    </span>
  )
}

const opaqueLogos = new Map<string, boolean>()

function isOpaque(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement('canvas')
    c.width = c.height = 16
    const ctx = c.getContext('2d')
    if (!ctx) return false
    ctx.drawImage(img, 0, 0, 16, 16)
    const px = ctx.getImageData(0, 0, 16, 16).data
    let solid = 0
    for (let i = 3; i < px.length; i += 4) if (px[i] > 200) solid++
    return solid / 256 > 0.55
  } catch {
    return false
  }
}

function LogoImg({ src, size }: { src: string; size: number }) {
  const [opaque, setOpaque] = useState(opaqueLogos.get(src))
  return (
    <img src={src} alt="" width={size} height={size} crossOrigin="anonymous" loading="lazy"
      onLoad={(e) => { if (opaque === undefined) { const o = isOpaque(e.currentTarget); opaqueLogos.set(src, o); setOpaque(o) } }}
      className={`shrink-0 object-contain ${opaque ? 'rounded-[4px] grayscale' : '[filter:brightness(0)_invert(1)]'}`}
      style={{ width: size, height: size }} />
  )
}

export function LeagueMark({ league, size = 24 }: { league: Pick<LeagueRef, 'code' | 'logo' | 'name'>; size?: number }) {
  if (league.logo) return <LogoImg src={league.logo} size={size} />
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-md border border-field-line bg-hover text-[8px] font-bold text-chip" style={{ width: size, height: size }}>
      {league.code}
    </span>
  )
}

export function Flag({ src, size = 16 }: { src?: string | null; size?: number }) {
  if (!src) return null
  return <img src={src} alt="" width={size} height={Math.round(size * 0.75)} loading="lazy" className="shrink-0 rounded-[2px] object-cover" style={{ width: size, height: Math.round(size * 0.75) }} />
}

export function Card({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`card ${className}`}>{children}</section>
}

export function CardTitle({ title, right, sub, icon: Icon }: { title: string; right?: ReactNode; sub?: string; icon?: LucideIcon }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
      <div className="min-w-0">
        <h2 className="h2 flex items-center gap-2">
          {Icon && <Icon size={20} strokeWidth={1.8} className="shrink-0 text-secondary" aria-hidden="true" />}
          {title}
        </h2>
        {sub && <p className="sub mt-1">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function ViewAll({ to, label = 'Xem tất cả' }: { to: string; label?: string }) {
  return <Link to={to} className="link-more mt-1">{label}<ArrowRight size={14} strokeWidth={2} aria-hidden="true" /></Link>
}

export function MatchStatus({ m, className = '' }: { m: MatchSummary; className?: string }) {
  if (m.status === 'live') {
    return (
      <span className={`inline-flex items-center gap-1.5 font-semibold text-white ${className}`}>
        <span className="live-dot" aria-hidden="true" />
        {m.status_short === 'HT' ? 'Nghỉ' : statusLabel(m)}
        <span className="sr-only">đang diễn ra</span>
      </span>
    )
  }
  return <span className={`font-medium text-muted ${className}`}>{statusLabel(m)}</span>
}

export function ProbBar({ p, height = 6, labels = false }: { p: { p_home: number; p_draw: number; p_away: number }; height?: number; labels?: boolean }) {
  const h = Math.round(p.p_home * 100), d = Math.round(p.p_draw * 100), a = Math.round(p.p_away * 100)
  return (
    <div>
      {labels && (
        <div className="mb-1.5 flex justify-between text-[11px] text-muted">
          <span>1 · <b className="font-semibold text-fg">{h}%</b></span><span>X · <b className="font-semibold text-secondary">{d}%</b></span><span>2 · <b className="font-semibold text-secondary">{a}%</b></span>
        </div>
      )}
      <div className="flex gap-0.5 overflow-hidden rounded-full" style={{ height }} role="img" aria-label={`Chủ nhà ${h}%, hoà ${d}%, khách ${a}%`}>
        <span style={{ flex: h, background: '#FFFFFF' }} />
        <span style={{ flex: d, background: '#555555' }} />
        <span style={{ flex: a, background: '#B8B8B8' }} />
      </div>
    </div>
  )
}

const FORM_STYLE: Record<Result, string> = {
  W: 'bg-white text-black',
  D: 'bg-[#555555] text-white',
  L: 'border border-[#555555] text-secondary',
}
const FORM_LABEL: Record<Result, string> = { W: 'Thắng', D: 'Hoà', L: 'Bại' }

export function FormChip({ r, size = 22 }: { r: Result; size?: number }) {
  return (
    <span title={FORM_LABEL[r]} className={`inline-flex shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${FORM_STYLE[r]}`} style={{ width: size, height: size }}>
      {RESULT_VI[r]}
    </span>
  )
}

export function FormRow({ results }: { results: Result[] }) {
  return (
    <span className="flex gap-1" aria-label={`Phong độ: ${results.map((r) => FORM_LABEL[r]).join(', ')}`}>
      {results.map((r, i) => <FormChip key={i} r={r} />)}
    </span>
  )
}

export function CompareBars({ rows, homeLabel, awayLabel }: { rows: CompareRow[]; homeLabel: string; awayLabel: string }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between gap-3 text-xs font-semibold text-muted"><span className="truncate">{homeLabel}</span><span className="truncate text-right">{awayLabel}</span></div>
      {rows.map((r) => {
        const hv = r.home_value ?? 0, av = r.away_value ?? 0
        const max = Math.max(hv, av) || 1
        return (
          <div key={r.key} className="border-t border-line-soft py-2.5">
            <div className="mb-1.5 flex justify-between text-[13px]"><strong className="font-semibold">{r.home ?? '–'}</strong><span className="text-secondary">{r.label}</span><strong className="font-semibold">{r.away ?? '–'}</strong></div>
            <div className="flex h-1.5 gap-1">
              <div className="flex flex-1 justify-end overflow-hidden rounded-full bg-bg"><span className="block h-full rounded-full bg-white" style={{ width: `${(hv / max) * 100}%` }} /></div>
              <div className="flex-1 overflow-hidden rounded-full bg-bg"><span className="block h-full rounded-full bg-secondary" style={{ width: `${(av / max) * 100}%` }} /></div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function Loading() {
  return <div className="card p-10 text-center text-secondary" role="status">Đang tải…</div>
}

export function ErrorBox({ error }: { error: unknown }) {
  return <div className="card p-10 text-center text-secondary" role="alert">Không tải được dữ liệu ({String((error as Error)?.message ?? error)}). Kiểm tra backend đã chạy chưa.</div>
}

export function Stat({ label, value, sub, size = 'md' }: { label: string; value: ReactNode; sub?: string; size?: 'md' | 'lg' }) {
  return (
    <div className={`rounded-xl border border-line bg-raised ${size === 'lg' ? 'px-5 py-4' : 'p-3.5'}`}>
      <p className="sub">{label}</p>
      <p className={`mt-1 font-bold leading-none tracking-tight ${size === 'lg' ? 'text-[30px]' : 'text-[22px]'}`}>{value}</p>
      {sub && <p className="sub mt-1.5">{sub}</p>}
    </div>
  )
}

export function PageHeading({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="page-title">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[640px] text-sm leading-relaxed text-secondary">{sub}</p>}
      </div>
      {right}
    </div>
  )
}
