import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTeam, useTeamCompare } from '../api'
import { fmtShortDate, fmtTime, matchLink, pct } from '../lib'
import type { TeamDetail } from '../types'
import { Card, CardTitle, CompareBars, Crest, ErrorBox, FormChip, FormRow, LeagueMark, Loading, MatchStatus } from '../components/ui'

export default function TeamPage() {
  const id = Number(useParams().id)
  const { data, error, isLoading } = useTeam(id)

  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && <TeamBody t={data} />}
    </div>
  )
}

function Kpi({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-5 py-4">
      <span className="sub">{label}</span>
      <b className="mb-1 mt-1.5 block text-[30px] font-bold leading-none tracking-tight">{value}</b>
      {sub && <span className="sub">{sub}</span>}
    </div>
  )
}

function TeamBody({ t }: { t: TeamDetail }) {
  const [other, setOther] = useState<number | null>(t.opponents[0]?.id ?? null)
  const cmp = useTeamCompare(t.team.id, other)
  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 px-6 py-7">
          <Crest team={t.team} size={88} />
          <div className="flex-[1_1_260px]">
            <h1 className="page-title">{t.team.name}</h1>
            <p className="sub mt-1.5 text-[13px]">{t.league.country} · <Link to={`/league/${t.league.id}`} className="underline-offset-2 hover:underline">{t.league.name}</Link>{t.team.venue ? ` · Sân ${t.team.venue}` : ''}</p>
          </div>
          <FormRow results={t.form.map((g) => g.result).reverse()} />
        </div>
      </Card>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
        <Kpi label="Thứ hạng" value={t.rank ?? '–'} sub={`${t.points ?? 0} điểm sau ${t.played} trận`} />
        <Kpi label="Điểm Elo" value={Math.round(t.elo)} sub={`${t.elo_change_5 >= 0 ? '+' : ''}${t.elo_change_5} sau 5 trận gần nhất`} />
        <Kpi label="Bàn thắng / trận" value={t.gf_avg?.toFixed(2) ?? '–'} sub={`${t.goals_for} bàn`} />
        <Kpi label="Bàn thua / trận" value={t.ga_avg?.toFixed(2) ?? '–'} sub={`${t.goals_against} bàn`} />
        <Kpi label="Giữ sạch lưới" value={t.clean_sheets} sub={t.played ? `${pct(t.clean_sheets / t.played)}% số trận` : undefined} />
      </div>

      <div className="flex flex-wrap items-start gap-5 md:gap-[22px]">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5 md:gap-[22px]">
          <Card className="p-6">
            <CardTitle title="Diễn biến điểm Elo" right={<span className="sub">Mùa {t.league.season}/{(t.league.season + 1) % 100} · theo trận</span>} />
            <EloChart points={t.elo_history.map((p) => p.elo)} />
          </Card>

          <Card className="p-6">
            <CardTitle title="Sân nhà và sân khách" />
            <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
              {(['home', 'away'] as const).map((v) => {
                const r = t.venues[v]
                return (
                  <div key={v} className="rounded-xl border border-line bg-bg p-4">
                    <p className="mb-3 font-bold">{v === 'home' ? 'Sân nhà' : 'Sân khách'}</p>
                    <Line label="Thắng – Hoà – Thua" value={`${r.w} – ${r.d} – ${r.l}`} />
                    <Line label="Bàn thắng : bàn thua" value={`${r.gf} : ${r.ga}`} />
                    <Line label="Tỉ lệ thắng" value={r.win_rate == null ? '–' : `${pct(r.win_rate)}%`} />
                    <div className="h-1.5 overflow-hidden rounded bg-line"><span className="block h-full bg-white" style={{ width: `${(r.win_rate ?? 0) * 100}%` }} /></div>
                  </div>
                )
              })}
            </div>
          </Card>

          <Card className="p-6">
            <CardTitle
              title="So sánh hai đội"
              right={
                <label className="flex items-center gap-2 text-[13px] text-secondary">
                  {t.team.name} với
                  <select value={other ?? ''} onChange={(e) => setOther(Number(e.target.value))} className="field font-semibold">
                    {t.opponents.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                </label>
              }
            />
            {cmp.data && <CompareBars rows={cmp.data.rows} homeLabel={cmp.data.team.name} awayLabel={cmp.data.other.name} />}
          </Card>
        </div>

        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-5 md:gap-[22px]">
          {!!t.live?.length && (
            <Card className="p-6">
              <CardTitle title="Đang diễn ra" />
              {t.live.map((m) => (
                <Link key={m.id} to={matchLink(m)} className="-mx-2 flex items-center gap-3 rounded-lg border-t border-line-soft px-2 py-3 text-[13px] hover:bg-raised">
                  <span className="w-12 shrink-0"><MatchStatus m={m} /></span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{m.home.name} – {m.away.name}</span>
                  <strong>{m.score.home} – {m.score.away}</strong>
                </Link>
              ))}
            </Card>
          )}
          <Card className="p-6">
            <CardTitle title="Lịch thi đấu sắp tới" sub="Tất cả giải đấu và cúp" />
            {!t.upcoming.length && <p className="sub">Chưa có lịch.</p>}
            {t.upcoming.map((m) => {
              const p = m.prediction
              const win = p ? (m.is_home ? p.p_home : p.p_away) : null
              const opp = m.is_home ? m.away : m.home
              return (
                <Link key={m.id} to={matchLink(m)} className="-mx-2 flex items-center gap-3 rounded-lg border-t border-line-soft px-2 py-3 transition-colors duration-[160ms] hover:bg-raised">
                  <span className="w-14 shrink-0 text-center">
                    <span className="block text-[13px] font-semibold">{fmtShortDate(m.kickoff)}</span>
                    <span className="block text-xs text-muted">{fmtTime(m.kickoff)}</span>
                  </span>
                  <Crest team={opp} size={26} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{m.is_home ? 'vs' : '@'} {opp.name}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted"><LeagueMark league={m.league} size={14} /><span className="truncate">{m.league.name}{m.round ? ` · ${m.round}` : ''}</span></span>
                  </span>
                  {win != null && <span className="shrink-0 text-right"><strong className="block text-[15px]">{pct(win)}%</strong><span className="text-[11px] text-muted">thắng</span></span>}
                </Link>
              )
            })}
          </Card>
          <Card className="p-6">
            <CardTitle title="Kết quả gần đây" />
            {!(t.results ?? t.form).length && <p className="sub">Chưa có dữ liệu.</p>}
            {(t.results ?? t.form).map((g) => (
              <Link key={g.match_id} to={`/match/${g.match_id}`} className="-mx-2 flex items-center gap-2.5 rounded-lg border-t border-line-soft px-2 py-2.5 text-[13px] hover:bg-raised">
                <FormChip r={g.result} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{g.home_team} – {g.away_team}</span>
                  {g.league && <span className="mt-0.5 block truncate text-xs text-muted">{g.league.name}</span>}
                </span>
                <span className="sub">{fmtShortDate(g.date)}</span>
                <strong className="w-9 text-right">{g.score}</strong>
              </Link>
            ))}
          </Card>
        </div>
      </div>
    </>
  )
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <div className="mb-2 flex justify-between text-[13px]"><span className="text-secondary">{label}</span><strong>{value}</strong></div>
)

function EloChart({ points }: { points: number[] }) {
  if (points.length < 2) return <p className="sub">Chưa đủ dữ liệu.</p>
  const W = 600, H = 220, L = 44, R = 590, T = 20, B = 180
  const lo = Math.floor((Math.min(...points) - 10) / 20) * 20
  const hi = Math.ceil((Math.max(...points) + 10) / 20) * 20
  const x = (i: number) => L + (i / (points.length - 1)) * (R - L)
  const y = (v: number) => B - ((v - lo) / (hi - lo)) * (B - T)
  const path = points.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const ticks = [lo, (lo + hi) / 2, hi]
  const last = points[points.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Điểm Elo từ ${Math.round(points[0])} lên ${Math.round(last)}`} className="block h-auto w-full">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={R} y1={y(t)} y2={y(t)} stroke="#2B2B2B" />
          <text x={0} y={y(t) + 4} fill="#858585" fontSize="11" fontFamily="Inter">{Math.round(t)}</text>
        </g>
      ))}
      <text x={L} y={206} fill="#858585" fontSize="11" fontFamily="Inter">Trận 1</text>
      <text x={R - 40} y={206} fill="#858585" fontSize="11" fontFamily="Inter">Trận {points.length}</text>
      <polyline points={path} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(last)} r="5" fill="#fff" />
    </svg>
  )
}
