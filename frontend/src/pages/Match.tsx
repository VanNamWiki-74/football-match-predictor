import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowLeftRight, ArrowUp, CalendarDays, ChevronRight, CircleCheck, CircleX, History, MapPin, Shirt, Trophy, UserRound } from 'lucide-react'
import { useLiveChannel, useMatch, useStandings } from '../api'
import { fmtDate, fmtShortDate, fmtTime, matchLink, pct, weekday } from '../lib'
import type { FormGame, LineupPlayer, MatchDetail, MatchEvent, MatchSummary, PredictionFull, StatRow, TeamLineup, WDLRecord } from '../types'
import { Card, CardTitle, CompareBars, Crest, ErrorBox, FormChip, FormRow, LeagueMark, Loading, MatchStatus, ProbBar } from '../components/ui'

type Tab = 'summary' | 'stats' | 'lineups' | 'prediction' | 'h2h' | 'table'
const TABS: { id: Tab; label: string }[] = [
  { id: 'summary', label: 'Tóm tắt' },
  { id: 'stats', label: 'Thống kê' },
  { id: 'lineups', label: 'Đội hình' },
  { id: 'prediction', label: 'Dự đoán & thẩm định' },
  { id: 'h2h', label: 'Đối đầu' },
  { id: 'table', label: 'Bảng xếp hạng' },
]

export default function MatchPage() {
  const id = Number(useParams().id)
  const { data, error, isLoading } = useMatch(id)
  useLiveChannel(`/ws/matches/${id}`, [['match', id]])
  const [params, setParams] = useSearchParams()

  if (isLoading) return <Wrap><Loading /></Wrap>
  if (error || !data) return <Wrap><ErrorBox error={error} /></Wrap>
  const m = data.match
  const fallback: Tab = m.status === 'scheduled' ? (data.prediction ? 'prediction' : 'h2h') : 'summary'
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : fallback) as Tab
  const select = (t: Tab) => setParams(t === fallback ? {} : { tab: t }, { replace: true })

  return (
    <Wrap>
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-[13px] text-secondary">
        <Link to="/" className="hover:text-white">Trang chủ</Link><ChevronRight size={14} className="self-center" aria-hidden="true" />
        <Link to={`/league/${m.league.id}`} className="hover:text-white">{m.league.name}</Link><ChevronRight size={14} className="self-center" aria-hidden="true" />
        <span className="text-white">{m.home.name} – {m.away.name}</span>
      </nav>
      <Card className="overflow-hidden">
        <MatchHeader m={m} />
        <div className="flex overflow-x-auto border-t border-line-soft px-2 md:px-4" role="tablist" aria-label="Nội dung trận đấu">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => select(t.id)}
              className={`tab shrink-0 whitespace-nowrap ${tab === t.id ? 'tab-active' : ''}`}>{t.label}</button>
          ))}
        </div>
      </Card>
      {tab === 'summary' && <SummaryTab d={data} go={select} />}
      {tab === 'stats' && <StatsTab d={data} />}
      {tab === 'lineups' && <LineupsTab d={data} />}
      {tab === 'prediction' && <PredictionTab d={data} />}
      {tab === 'h2h' && <H2HTab d={data} />}
      {tab === 'table' && <TableTab m={m} />}
    </Wrap>
  )
}

const Wrap = ({ children }: { children: React.ReactNode }) => <div className="flex flex-col gap-5 md:gap-[22px]">{children}</div>
const Empty = ({ children }: { children: React.ReactNode }) => <Card className="p-8 text-center text-secondary">{children}</Card>
const Side = ({ children }: { children: React.ReactNode }) => <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-5 md:gap-[22px]">{children}</div>
const Main = ({ children }: { children: React.ReactNode }) => <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5 md:gap-[22px]">{children}</div>
const Cols = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap items-start gap-5 md:gap-[22px]">{children}</div>

function MatchHeader({ m }: { m: MatchSummary }) {
  const d = new Date(m.kickoff)
  const live = m.status === 'live'
  return (
    <>
      <div className="flex flex-wrap justify-between gap-2 border-b border-line-soft px-4 py-3.5 text-xs font-semibold text-secondary md:px-6">
        <span className="flex items-center gap-2"><LeagueMark league={m.league} size={20} />{m.league.country} · {m.league.name}{m.round ? ` · ${m.round}` : ''}</span>
        {live ? <span className="flex items-center gap-2 text-white"><span className="live-dot" aria-hidden="true" />Cập nhật trực tiếp</span> : <span>{fmtDate(m.kickoff)} {fmtTime(m.kickoff)}</span>}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3 px-3 py-6 md:mx-auto md:max-w-[760px] md:gap-x-10 md:px-6 md:py-8">
        <TeamBlock m={m} side="home" />
        <div className="flex flex-col items-center gap-2 pt-3 text-center md:pt-4">
          {m.status === 'scheduled' ? (
            <>
              <span className="text-[32px] font-bold leading-none tracking-tight md:text-[44px]">{fmtTime(m.kickoff)}</span>
              <span className="text-[13px] text-secondary">{weekday(d)}, {fmtDate(m.kickoff)}</span>
              <span className="badge mt-1.5">Chưa bắt đầu</span>
            </>
          ) : (
            <>
              <span className="whitespace-nowrap text-[38px] font-bold leading-none tracking-tight md:text-[64px]">{m.score.home} – {m.score.away}</span>
              {live ? (
                <span className="flex items-center gap-2 text-base font-semibold text-white"><span className="live-dot" aria-hidden="true" />{m.status_short === 'HT' ? 'Nghỉ giữa hiệp' : `${m.minute}'`}</span>
              ) : (
                <span className="text-sm font-bold text-secondary">Kết thúc</span>
              )}
              {m.ht && <span className="sub">Hiệp 1: {m.ht.home} – {m.ht.away}</span>}
            </>
          )}
        </div>
        <TeamBlock m={m} side="away" />
      </div>
    </>
  )
}

function TeamBlock({ m, side }: { m: MatchSummary; side: 'home' | 'away' }) {
  const t = m[side]
  return (
    <Link to={`/team/${t.id}`} className="flex min-w-0 flex-col items-center gap-2.5 text-center md:gap-3">
      <span className="md:hidden"><Crest team={t} size={56} /></span><span className="hidden md:block"><Crest team={t} size={84} /></span>
      <span className="text-[15px] font-bold leading-tight md:text-2xl">{t.name}</span>
    </Link>
  )
}

function SummaryTab({ d, go }: { d: MatchDetail; go: (t: Tab) => void }) {
  const m = d.match
  const top = d.stats?.periods[0]?.groups[0]
  return (
    <Cols>
      <Main>
        {m.status === 'scheduled' ? (
          <Card className="p-6">
            <CardTitle title="Trận đấu chưa bắt đầu" sub="Diễn biến sẽ được cập nhật trực tiếp khi trận đấu diễn ra" />
            {d.prediction && <ProbabilityCard p={d.prediction} m={m} compact />}
          </Card>
        ) : (
          <Timeline d={d} />
        )}
      </Main>
      <Side>
        {d.prediction && m.status !== 'scheduled' && <Verdict p={d.prediction} m={m} onMore={() => go('prediction')} />}
        {top && (
          <Card className="p-6">
            <CardTitle title="Thống kê chính" right={<button type="button" className="link-more" onClick={() => go('stats')}>Xem tất cả</button>} />
            {top.rows.map((r) => <StatBar key={r.key} r={r} />)}
          </Card>
        )}
        <MatchInfo d={d} />
        {!!d.other_live.length && (
          <Card className="p-6">
            <CardTitle title="Trận khác đang diễn ra" />
            {d.other_live.map((o) => (
              <Link key={o.id} to={matchLink(o)} className="flex items-center gap-3 border-t border-line-soft py-2.5 text-[13px]">
                <span className="w-12"><MatchStatus m={o} /></span>
                <span className="min-w-0 flex-1 truncate">{o.home.name} – {o.away.name}</span>
                <strong>{o.score.home} – {o.score.away}</strong>
              </Link>
            ))}
          </Card>
        )}
      </Side>
    </Cols>
  )
}

function MatchInfo({ d }: { d: MatchDetail }) {
  const m = d.match
  const rows: [React.ComponentType<{ size?: number; className?: string }>, string, string | null][] = [
    [CalendarDays, 'Thời gian', `${weekday(new Date(m.kickoff))}, ${fmtDate(m.kickoff)} · ${fmtTime(m.kickoff)}`],
    [Trophy, 'Giải đấu', `${m.league.name}${m.round ? ` · ${m.round}` : ''}`],
    [MapPin, 'Sân vận động', m.venue],
    [UserRound, 'Trọng tài', d.referee],
  ]
  return (
    <Card className="p-6">
      <CardTitle title="Thông tin trận đấu" />
      {rows.filter(([, , v]) => v).map(([Icon, k, v]) => (
        <div key={k} className="flex items-center gap-3 border-t border-line-soft py-2.5 text-[13px]">
          <Icon size={16} className="shrink-0 text-muted" />
          <span className="w-28 shrink-0 text-secondary">{k}</span>
          <span className="min-w-0 font-semibold">{v}</span>
        </div>
      ))}
    </Card>
  )
}

const ICON: Record<MatchEvent['type'], { cls: string; glyph: React.ReactNode; label: string }> = {
  goal: { cls: 'h-[22px] w-[22px] rounded-full bg-white text-black text-[11px] font-bold', glyph: 'G', label: 'Bàn thắng' },
  yellow_card: { cls: 'h-[18px] w-[13px] rounded-sm bg-[#FACC15]', glyph: '', label: 'Thẻ vàng' },
  red_card: { cls: 'h-[18px] w-[13px] rounded-sm bg-[#EF4444]', glyph: '', label: 'Thẻ đỏ' },
  substitution: { cls: 'h-[22px] w-[22px] rounded-full border border-[#555555] text-xs', glyph: <ArrowLeftRight size={12} strokeWidth={2} aria-hidden="true" />, label: 'Thay người' },
  corner: { cls: 'h-[22px] w-[22px] rounded-full border border-[#555555] text-[10px]', glyph: 'PG', label: 'Phạt góc' },
}

function EventIcon({ e }: { e: Pick<MatchEvent, 'type'> }) {
  const i = ICON[e.type]
  return <span role="img" aria-label={i.label} className={`inline-flex shrink-0 items-center justify-center ${i.cls}`}>{i.glyph}</span>
}

function Timeline({ d }: { d: MatchDetail }) {
  const m = d.match
  const first = d.events.filter((e) => e.minute <= 45)
  const second = d.events.filter((e) => e.minute > 45)
  const showSecond = m.status === 'finished' || (m.minute ?? 0) > 45 || m.status_short === '2H'
  const goals = (evs: MatchEvent[], side: 'home' | 'away') => evs.filter((e) => e.type === 'goal' && e.side === side).length
  return (
    <Card className="p-6">
      <CardTitle title="Diễn biến trận đấu" right={m.status === 'live' ? <span className="sub">Tự động cập nhật</span> : undefined} />
      <HalfDivider label="Hiệp 1" score={`${goals(first, 'home')} – ${goals(first, 'away')}`} />
      {first.map((e) => <EventRow key={e.id} e={e} />)}
      {showSecond && (
        <>
          <HalfDivider label="Hiệp 2" score={`${goals(second, 'home')} – ${goals(second, 'away')}`} />
          {second.map((e) => <EventRow key={e.id} e={e} />)}
        </>
      )}
      {!d.events.length && <p className="sub py-6 text-center">Chưa có sự kiện nào.</p>}
      <div className="mt-4 flex flex-wrap gap-4 border-t border-line-soft pt-4 text-xs text-secondary">
        {(['goal', 'yellow_card', 'red_card', 'substitution'] as const).map((t) => (
          <span key={t} className="flex items-center gap-1.5"><EventIcon e={{ type: t }} />{ICON[t].label}</span>
        ))}
      </div>
    </Card>
  )
}

const HalfDivider = ({ label, score }: { label: string; score: string }) => (
  <div className="my-3 flex justify-between rounded-lg border border-line bg-bg px-3.5 py-2 text-xs font-bold text-secondary"><span>{label}</span><span>{score}</span></div>
)

function EventRow({ e }: { e: MatchEvent }) {
  const sub = e.type === 'substitution'
  const body = (
    <div className={`flex items-center gap-2.5 ${e.side === 'home' ? 'flex-row-reverse text-right' : ''}`}>
      <EventIcon e={e} />
      <div className="min-w-0">
        <p className="text-[13px] font-semibold">
          {sub && <ArrowUp size={12} className="mr-1 inline text-white" aria-label="Vào sân" />}{e.player ?? '—'}
        </p>
        {e.detail && (
          <p className="sub mt-0.5">
            {sub && e.detail.startsWith('Ra: ') ? <><ArrowDown size={12} className="mr-1 inline" aria-label="Ra sân" />{e.detail.slice(4)}</> : e.detail}
          </p>
        )}
      </div>
    </div>
  )
  return (
    <div className="grid min-h-[52px] grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)] items-center">
      <div className="flex justify-end">{e.side === 'home' && body}</div>
      <div className="relative flex items-center justify-center self-stretch">
        <span className="absolute inset-y-0 left-1/2 border-l border-line" />
        <span className="relative rounded-full border border-line bg-surface px-2 py-0.5 text-xs font-bold">{e.minute}{e.extra ? `+${e.extra}` : ''}'</span>
      </div>
      <div className="flex">{e.side === 'away' && body}</div>
    </div>
  )
}

function StatBar({ r }: { r: StatRow }) {
  const total = r.home + r.away || 1
  const lead = r.home === r.away ? 0 : r.home > r.away ? 1 : -1
  return (
    <div className="py-2">
      <div className="mb-1.5 grid grid-cols-[minmax(40px,auto)_1fr_minmax(40px,auto)] items-center gap-2 text-[13px]">
        <span className={lead >= 0 ? 'font-bold' : 'text-secondary'}>{r.home_text}</span>
        <span className="text-center text-secondary">{r.label}</span>
        <span className={`text-right ${lead <= 0 ? 'font-bold' : 'text-secondary'}`}>{r.away_text}</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="flex h-1.5 justify-end overflow-hidden rounded bg-bg">
          <span className={`h-full rounded ${lead >= 0 ? 'bg-white' : 'bg-[#555555]'}`} style={{ width: `${(r.home / total) * 100}%` }} />
        </div>
        <div className="flex h-1.5 overflow-hidden rounded bg-bg">
          <span className={`h-full rounded ${lead <= 0 ? 'bg-white' : 'bg-[#555555]'}`} style={{ width: `${(r.away / total) * 100}%` }} />
        </div>
      </div>
    </div>
  )
}

function StatsTab({ d }: { d: MatchDetail }) {
  const [params, setParams] = useSearchParams()
  const s = d.stats
  if (!s) {
    return <Empty>{d.match.status === 'scheduled' ? 'Thống kê sẽ có khi trận đấu bắt đầu.' : 'Chưa có thống kê cho trận đấu này.'}</Empty>
  }
  const period = s.periods.find((p) => p.key === params.get('period')) ?? s.periods[0]
  return (
    <Card className="p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {s.periods.length > 1 ? (
          <div className="flex gap-1.5" role="tablist" aria-label="Chọn hiệp">
            {s.periods.map((p) => (
              <button key={p.key} type="button" role="tab" aria-selected={p.key === period.key}
                onClick={() => setParams((prev) => { const n = new URLSearchParams(prev); n.set('period', p.key); return n }, { replace: true })}
                className={`seg ${p.key === period.key ? 'seg-on' : ''}`}>{p.label}</button>
            ))}
          </div>
        ) : <span className="sub">{period.label}</span>}
        <span className="flex items-center gap-2 text-xs text-secondary">
          <Crest team={d.match.home} size={18} />{d.match.home.short}<span className="text-muted">vs</span>{d.match.away.short}<Crest team={d.match.away} size={18} />
        </span>
      </div>
      <div className="mx-auto max-w-[760px]">
        {period.groups.map((g) => (
          <section key={g.title} className="mb-5 last:mb-0">
            <h3 className="mb-1 rounded-lg bg-raised px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-secondary">{g.title}</h3>
            {g.rows.map((r) => <StatBar key={r.key} r={r} />)}
          </section>
        ))}
      </div>
      {s.source && <p className="sub mt-4 border-t border-line-soft pt-3">Nguồn dữ liệu: {s.source === 'demo' ? 'mô phỏng (chế độ demo)' : s.source}</p>}
    </Card>
  )
}

function formationLines(t: TeamLineup): LineupPlayer[][] {
  const sizes = t.formation.split('-').map(Number).filter((n) => n > 0)
  const rest = t.start.slice(1)
  const lines: LineupPlayer[][] = [t.start.slice(0, 1)]
  let i = 0
  for (const n of sizes) { lines.push(rest.slice(i, i + n)); i += n }
  if (i < rest.length) lines.push(rest.slice(i))
  return lines
}

function PitchPlayer({ p }: { p: LineupPlayer }) {
  const last = p.name.split(' ').slice(-1)[0]
  return (
    <div className="flex w-[64px] flex-col items-center gap-1 md:w-[84px]">
      <span className="relative">
        <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold md:h-9 md:w-9 ${p.pos === 'G' ? 'bg-[#B8B8B8] text-black' : 'bg-white text-black'}`}>{p.num}</span>
        {p.rating != null && <span className="absolute -right-4 -top-1.5 rounded bg-black/80 px-1 text-[10px] font-bold text-white ring-1 ring-line">{p.rating.toFixed(1)}</span>}
        {p.captain && <span className="absolute -left-2 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-black text-[9px] font-bold text-white ring-1 ring-line" title="Đội trưởng">C</span>}
        {p.out != null && <span className="absolute -bottom-1 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-black ring-1 ring-line" title={`Ra sân phút ${p.out}`}><ArrowDown size={10} /></span>}
      </span>
      <span className="w-full truncate text-center text-[11px] font-semibold md:text-xs">{last}</span>
    </div>
  )
}

function Pitch({ home, away }: { home: TeamLineup; away: TeamLineup }) {
  const h = formationLines(home)
  const a = formationLines(away).reverse().map((l) => [...l].reverse())
  return (
    <div className="relative overflow-hidden rounded-xl border border-field-line bg-field">
      <span aria-hidden className="absolute inset-x-0 top-1/2 border-t border-field-line" />
      <span aria-hidden className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-field-line" />
      <span aria-hidden className="absolute left-1/2 top-0 h-[11%] w-[44%] -translate-x-1/2 border-x border-b border-field-line" />
      <span aria-hidden className="absolute bottom-0 left-1/2 h-[11%] w-[44%] -translate-x-1/2 border-x border-t border-field-line" />
      <div className="relative flex flex-col gap-3 px-1 py-4 md:gap-4">
        <div className="flex items-center justify-between px-3 text-xs text-secondary"><span className="font-semibold text-white">{home.formation}</span><span>Chủ nhà</span></div>
        {h.map((line, i) => <div key={`h${i}`} className="flex justify-around">{line.map((p) => <PitchPlayer key={p.num} p={p} />)}</div>)}
        <div className="h-2" />
        {a.map((line, i) => <div key={`a${i}`} className="flex justify-around">{line.map((p) => <PitchPlayer key={p.num} p={p} />)}</div>)}
        <div className="flex items-center justify-between px-3 text-xs text-secondary"><span className="font-semibold text-white">{away.formation}</span><span>Đội khách</span></div>
      </div>
    </div>
  )
}

function PlayerLine({ p, sub }: { p: LineupPlayer; sub?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 border-t border-line-soft py-2 text-[13px]">
      <span className="w-6 text-right text-xs font-bold text-muted">{p.num}</span>
      <span className="min-w-0 flex-1 truncate">
        {p.name}{p.pos === 'G' && <span className="ml-1 text-muted">(TM)</span>}{p.captain && <span className="ml-1 text-muted">(C)</span>}
      </span>
      {sub && p.in != null && <span className="flex items-center gap-0.5 text-xs text-secondary"><ArrowUp size={12} />{p.in}'</span>}
      {!sub && p.out != null && <span className="flex items-center gap-0.5 text-xs text-muted"><ArrowDown size={12} />{p.out}'</span>}
      {p.rating != null && <span className="w-9 rounded bg-raised py-0.5 text-center text-xs font-bold">{p.rating.toFixed(1)}</span>}
    </div>
  )
}

function LineupsTab({ d }: { d: MatchDetail }) {
  const l = d.lineups
  const m = d.match
  if (!l) {
    return <Empty>{m.status === 'scheduled' ? 'Đội hình ra sân thường được công bố khoảng 1 giờ trước giờ bóng lăn.' : 'Chưa có dữ liệu đội hình cho trận đấu này.'}</Empty>
  }
  const sides = [['home', l.home], ['away', l.away]] as const
  const section = (title: string, render: (t: TeamLineup) => React.ReactNode, wide = true) => (
    <Card className="p-6">
      <CardTitle title={title} />
      <div className={`grid gap-x-8 gap-y-4 ${wide ? 'md:grid-cols-2' : ''}`}>
        {sides.map(([s, t]) => (
          <div key={s} className="min-w-0">
            <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-secondary"><Crest team={m[s]} size={18} />{m[s].name}</p>
            {render(t)}
          </div>
        ))}
      </div>
    </Card>
  )
  return (
    <Cols>
      <Main>
        <Card className="p-4 md:p-6">
          <CardTitle title="Sơ đồ ra sân" icon={Shirt}
            right={l.home.rating != null && l.away.rating != null ? <span className="sub">Điểm trung bình: {l.home.rating.toFixed(1)} – {l.away.rating.toFixed(1)}</span> : undefined} />
          <Pitch home={l.home} away={l.away} />
          {l.source && <p className="sub mt-3">Nguồn: {l.source === 'demo' ? 'mô phỏng (chế độ demo)' : l.source}</p>}
        </Card>
      </Main>
      <Side>
        {section('Đội hình xuất phát', (t) => t.start.map((p) => <PlayerLine key={p.num} p={p} />), false)}
      </Side>
      <div className="flex w-full flex-col gap-5 md:gap-[22px]">
        {section('Dự bị', (t) => [...t.subs].sort((a, b) => (a.in ?? 999) - (b.in ?? 999)).map((p) => <PlayerLine key={p.num} p={p} sub />))}
        {(l.home.missing.length > 0 || l.away.missing.length > 0) && section('Cầu thủ vắng mặt', (t) => (
          t.missing.length ? t.missing.map((x) => (
            <div key={x.name} className="flex justify-between gap-3 border-t border-line-soft py-2 text-[13px]"><span>{x.name}</span><span className="text-right text-secondary">{x.reason}</span></div>
          )) : <p className="sub border-t border-line-soft py-2">Không có</p>
        ))}
        {section('Huấn luyện viên', (t) => <p className="border-t border-line-soft py-2 text-[13px] font-semibold">{t.coach ?? '—'}</p>)}
      </div>
    </Cols>
  )
}

const PICK_LABEL = (m: MatchSummary, k: 'home' | 'draw' | 'away') => (k === 'draw' ? 'Hoà' : `${m[k].name} thắng`)

function actualOutcome(m: MatchSummary): 'home' | 'draw' | 'away' | null {
  const { home, away } = m.score
  if (home == null || away == null) return null
  return home > away ? 'home' : home < away ? 'away' : 'draw'
}

function Verdict({ p, m, onMore }: { p: PredictionFull; m: MatchSummary; onMore?: () => void }) {
  const actual = actualOutcome(m)
  const final = m.status === 'finished'
  const ok = actual === p.pick
  const prob = actual ? { home: p.p_home, draw: p.p_draw, away: p.p_away }[actual] : null
  const hitIdx = p.top_scores.findIndex((s) => s.home === m.score.home && s.away === m.score.away)
  return (
    <Card className="p-6">
      <CardTitle title={final ? 'Thẩm định dự đoán' : 'Dự đoán so với diễn biến'} sub={final ? 'So sánh dự đoán trước trận với kết quả' : 'Tạm tính theo tỉ số hiện tại'}
        right={onMore ? <button type="button" className="link-more" onClick={onMore}>Chi tiết</button> : undefined} />
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-line bg-bg p-4">
        {ok ? <CircleCheck size={28} className="shrink-0 text-white" /> : <CircleX size={28} className="shrink-0 text-muted" />}
        <div className="min-w-0">
          <p className="text-[15px] font-bold">{ok ? (final ? 'Dự đoán đúng' : 'Đang khớp dự đoán') : (final ? 'Dự đoán sai' : 'Chưa khớp dự đoán')}</p>
          <p className="sub mt-0.5">Mô hình chọn: <span className="text-white">{PICK_LABEL(m, p.pick)}</span>{actual && <> · {final ? 'Kết quả' : 'Hiện tại'}: <span className="text-white">{PICK_LABEL(m, actual)} {m.score.home}–{m.score.away}</span></>}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 text-[13px]">
        <div className="rounded-lg border border-line px-3 py-2.5"><p className="sub">Xác suất đã gán cho kết quả này</p><p className="mt-1 text-xl font-bold">{prob != null ? `${pct(prob)}%` : '—'}</p></div>
        <div className="rounded-lg border border-line px-3 py-2.5"><p className="sub">Tỉ số trong Top 3</p><p className="mt-1 text-xl font-bold">{hitIdx >= 0 ? `Có (#${hitIdx + 1})` : 'Không'}</p></div>
      </div>
    </Card>
  )
}

function MatchScore({ p, m }: { p: PredictionFull; m: MatchSummary }) {
  const actual = actualOutcome(m)
  if (!actual || m.status !== 'finished') return null
  const probs = [p.p_home, p.p_draw, p.p_away]
  const idx = { home: 0, draw: 1, away: 2 }[actual]
  const brier = probs.reduce((s, q, i) => s + (q - (i === idx ? 1 : 0)) ** 2, 0)
  const logLoss = -Math.log(Math.max(probs[idx], 1e-6))
  return (
    <Card className="p-6">
      <CardTitle title="Chỉ số đánh giá của trận này" sub="Cùng thước đo dùng để đánh giá mô hình trên tập kiểm thử" />
      <div className="grid grid-cols-3 gap-3 text-[13px]">
        <div className="rounded-lg border border-line px-3 py-2.5"><p className="sub">Brier score</p><p className="mt-1 text-xl font-bold">{brier.toFixed(3)}</p></div>
        <div className="rounded-lg border border-line px-3 py-2.5"><p className="sub">Log loss</p><p className="mt-1 text-xl font-bold">{logLoss.toFixed(3)}</p></div>
        <div className="rounded-lg border border-line px-3 py-2.5"><p className="sub">Sai số số bàn</p><p className="mt-1 text-xl font-bold">{(Math.abs(p.expected_home_goals - (m.score.home ?? 0)) / 2 + Math.abs(p.expected_away_goals - (m.score.away ?? 0)) / 2).toFixed(2)}</p></div>
      </div>
      <p className="sub mt-3 leading-relaxed">Brier và log loss càng thấp càng tốt. Mức tham chiếu trên toàn mùa kiểm thử: Brier ≈ 0,596, log loss ≈ 0,998 (xem trang Mô hình AI).</p>
    </Card>
  )
}

function PredictionTab({ d }: { d: MatchDetail }) {
  const m = d.match
  const p = d.prediction
  if (!p) return <Empty>{m.league.code === 'INT' ? 'Mô hình chỉ dự đoán cho 5 giải hàng đầu châu Âu (Anh, Tây Ban Nha, Ý, Đức, Pháp).' : 'Chưa có dự đoán cho trận này.'}</Empty>
  return (
    <Cols>
      <Main>
        {p.retro && (
          <Card className="flex items-start gap-3 p-4 text-[13px] text-secondary">
            <History size={18} strokeWidth={1.8} className="mt-0.5 shrink-0 text-white" aria-hidden="true" />
            <span><strong className="text-white">Nhận định hồi cứu.</strong> Bài viết được tạo sau khi trận đã diễn ra, nhưng mô hình chỉ dùng dữ liệu có trước giờ bóng lăn, nên có thể dùng để đánh giá độ chính xác.</span>
          </Card>
        )}
        {m.status !== 'scheduled' && <Verdict p={p} m={m} />}
        <ProbabilityCard p={p} m={m} />
        <TopScores p={p} current={m.status !== 'scheduled' ? m.score : undefined} final={m.status === 'finished'} />
        <MatchScore p={p} m={m} />
        {p.preview_text && <Article text={p.preview_text} />}
      </Main>
      <Side>
        <Factors p={p} m={m} />
        <Card className="p-6"><CardTitle title="So sánh chỉ số trước trận" /><CompareBars rows={d.compare} homeLabel={m.home.short} awayLabel={m.away.short} /></Card>
        <FormCard d={d} />
      </Side>
    </Cols>
  )
}

function ProbabilityCard({ p, m, compact = false }: { p: PredictionFull; m: MatchSummary; compact?: boolean }) {
  const body = (
    <>
      <div className="mb-4 grid grid-cols-3 gap-3">
        {(['home', 'draw', 'away'] as const).map((k, i) => {
          const v = { home: p.p_home, draw: p.p_draw, away: p.p_away }[k]
          return (
            <div key={k} className={i === 1 ? 'text-center' : i === 2 ? 'text-right' : ''}>
              <p className={`text-[36px] font-bold leading-none md:text-[44px] ${p.pick === k ? '' : 'text-secondary'}`}>{pct(v)}%</p>
              <p className="sub mt-1.5 truncate">{k === 'draw' ? 'Hoà' : `${m[k].name} thắng`}</p>
            </div>
          )
        })}
      </div>
      <ProbBar p={p} height={12} />
      <div className="mt-5 flex flex-wrap gap-3">
        <div className="flex flex-[1_1_200px] items-center justify-between rounded-lg border border-white bg-bg px-4 py-3.5">
          <span className="sub">Kết quả mô hình chọn</span>
          <strong className="text-[17px] font-bold">{PICK_LABEL(m, p.pick)}</strong>
        </div>
        <div className="flex flex-[1_1_200px] items-center justify-between rounded-lg border border-line bg-bg px-4 py-3.5">
          <span className="sub">Bàn thắng kỳ vọng (λ)</span>
          <strong className="text-[20px] font-bold">{p.expected_home_goals.toFixed(2)} – {p.expected_away_goals.toFixed(2)}</strong>
        </div>
      </div>
    </>
  )
  if (compact) return body
  return (
    <Card className="p-6">
      <CardTitle title="Xác suất kết quả" right={<span className="sub">{p.model} · {fmtShortDate(p.created_at)} {fmtTime(p.created_at)}</span>} />
      {body}
    </Card>
  )
}

function TopScores({ p, current, final }: { p: PredictionFull; current?: { home: number | null; away: number | null }; final?: boolean }) {
  const max = p.top_scores[0]?.p || 1
  return (
    <Card className="p-6">
      <CardTitle title="Top 3 tỉ số khả năng cao nhất" right={<span className="sub">Poisson + Dixon-Coles</span>} />
      <div className="grid grid-cols-3 gap-3">
        {p.top_scores.map((s, i) => {
          const hit = current && s.home === current.home && s.away === current.away
          return (
            <div key={i} className={`flex flex-col gap-2.5 rounded-xl border bg-bg p-3 md:p-4 ${i === 0 || hit ? 'border-white' : 'border-line'}`}>
              <span className="sub">#{i + 1}{hit && <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-black">{final ? 'Chính xác' : 'Đang khớp'}</span>}</span>
              <span className="text-3xl font-bold leading-none tracking-wide md:text-4xl">{s.home} – {s.away}</span>
              <div className="h-1 overflow-hidden rounded bg-line"><span className={`block h-full ${i === 0 ? 'bg-white' : 'bg-secondary'}`} style={{ width: `${(s.p / max) * 100}%` }} /></div>
              <span className="text-[13px] font-semibold">{(s.p * 100).toFixed(1)}%</span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function Article({ text }: { text: string }) {
  const sections = text.split(/\n\n/).map((s) => {
    const [first, ...rest] = s.split('\n')
    return first.startsWith('### ') ? { title: first.slice(4), body: rest.join(' ') } : { title: '', body: s }
  })
  return (
    <Card className="p-6">
      <CardTitle title="Bài phân tích trước trận" right={<span className="sub">Tạo tự động từ dữ liệu thống kê</span>} />
      {sections.map((s, i) => (
        <div key={i} className="mb-4 last:mb-0">
          {s.title && <h3 className="mb-1.5 text-[15px] font-bold">{s.title}</h3>}
          <p className="leading-relaxed text-secondary">{s.body}</p>
        </div>
      ))}
    </Card>
  )
}

function Factors({ p, m }: { p: PredictionFull; m: MatchSummary }) {
  const dir = { home: `nghiêng ${m.home.name}`, away: `nghiêng ${m.away.name}`, neutral: 'cân bằng' }
  return (
    <Card className="p-6">
      <CardTitle title="Yếu tố ảnh hưởng chính" sub="Mức đóng góp vào dự đoán (SHAP)" />
      {p.factors.map((f) => (
        <div key={f.feature} className="py-2">
          <div className="mb-1.5 flex justify-between gap-2 text-[13px]"><span>{f.label}</span><span className="whitespace-nowrap text-secondary">{dir[f.favours]}</span></div>
          <div className="h-1.5 overflow-hidden rounded bg-bg"><span className="block h-full rounded bg-white" style={{ width: `${Math.max(3, f.impact * 100)}%` }} /></div>
        </div>
      ))}
    </Card>
  )
}

function FormCard({ d }: { d: MatchDetail }) {
  return (
    <Card className="p-6">
      <CardTitle title="Phong độ 5 trận gần nhất" />
      {(['home', 'away'] as const).map((s) => (
        <div key={s} className="mb-3 flex items-center justify-between gap-3 last:mb-0">
          <span className="flex min-w-0 items-center gap-2 text-[13px] font-semibold"><Crest team={d.match[s]} size={20} /><span className="truncate">{d.match[s].name}</span></span>
          <FormRow results={d.form[s].map((g) => g.result)} />
        </div>
      ))}
    </Card>
  )
}

function GameRow({ g }: { g: FormGame }) {
  return (
    <Link to={`/match/${g.match_id}`} className="grid grid-cols-[64px_minmax(0,1fr)_40px_26px] items-center gap-2.5 border-t border-line-soft py-2 text-[13px] transition-colors duration-[160ms] hover:bg-raised">
      <span className="text-xs text-secondary">{fmtDate(g.date)}</span>
      <span className="min-w-0">
        <span className={`block truncate ${g.home ? 'font-semibold' : ''}`}>{g.home_team}</span>
        <span className={`block truncate ${!g.home ? 'font-semibold' : ''}`}>{g.away_team}</span>
      </span>
      <strong className="whitespace-nowrap text-right">{g.score}</strong>
      <FormChip r={g.result} size={22} />
    </Link>
  )
}

function RecordBar({ r, home, away }: { r: WDLRecord; home: string; away: string }) {
  if (!r.n) return null
  return (
    <div className="mb-3">
      <div className="mb-1.5 flex justify-between text-xs text-secondary"><span>{home}: {r.w} thắng</span><span>{r.d} hoà</span><span>{away}: {r.l} thắng</span></div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded">
        <span className="bg-white" style={{ flex: r.w }} /><span className="bg-[#555555]" style={{ flex: r.d }} /><span className="bg-[#B8B8B8]" style={{ flex: r.l }} />
      </div>
    </div>
  )
}

type H2HFilter = 'all' | 'venue'

function summarize(games: FormGame[]): WDLRecord {
  const w = games.filter((g) => g.result === 'W').length
  const dr = games.filter((g) => g.result === 'D').length
  const l = games.length - w - dr
  const gf = games.reduce((n, g) => n + g.gf, 0)
  const ga = games.reduce((n, g) => n + g.ga, 0)
  const n = games.length
  return { n, w, d: dr, l, gf, ga, gf_avg: n ? gf / n : null, ga_avg: n ? ga / n : null, win_rate: n ? w / n : null, points: 3 * w + dr }
}

function H2HRow({ g }: { g: FormGame }) {
  const homeWon = g.gf !== g.ga && (g.home ? g.gf > g.ga : g.ga > g.gf)
  const awayWon = g.gf !== g.ga && !homeWon
  return (
    <Link to={`/match/${g.match_id}`} className="-mx-2 grid grid-cols-[72px_minmax(0,1fr)_28px_26px] items-center gap-3 rounded-lg border-t border-line-soft px-2 py-2.5 text-[13px] transition-colors duration-[160ms] hover:bg-raised md:grid-cols-[88px_minmax(0,160px)_minmax(0,1fr)_28px_26px]">
      <span className="text-xs text-secondary">{fmtDate(g.date)}</span>
      <span className="hidden min-w-0 items-center gap-1.5 text-xs text-muted md:flex">
        {g.league?.logo && <img src={g.league.logo} alt="" className="h-4 w-4 shrink-0 object-contain [filter:brightness(0)_invert(1)]" />}
        <span className="truncate">{g.league?.name}</span>
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className={`flex items-center gap-2 ${homeWon ? 'font-semibold text-white' : 'text-secondary'}`}>
          {g.home_logo && <img src={g.home_logo} alt="" className="h-[18px] w-[18px] shrink-0 object-contain" />}<span className="truncate">{g.home_team}</span>
        </span>
        <span className={`flex items-center gap-2 ${awayWon ? 'font-semibold text-white' : 'text-secondary'}`}>
          {g.away_logo && <img src={g.away_logo} alt="" className="h-[18px] w-[18px] shrink-0 object-contain" />}<span className="truncate">{g.away_team}</span>
        </span>
      </span>
      <span className="flex flex-col items-end gap-1 font-bold">{g.score.split('–').map((x, i) => <span key={i}>{x}</span>)}</span>
      <FormChip r={g.result} size={22} />
    </Link>
  )
}

function UpcomingList({ ms, teamId }: { ms: MatchSummary[]; teamId: number }) {
  if (!ms.length) return <p className="sub">Chưa có lịch.</p>
  return (
    <>
      {ms.map((x) => {
        const isHome = x.home.id === teamId
        const opp = isHome ? x.away : x.home
        return (
          <Link key={x.id} to={matchLink(x)} className="-mx-2 flex items-center gap-3 rounded-lg border-t border-line-soft px-2 py-2.5 text-[13px] transition-colors duration-[160ms] hover:bg-raised">
            <span className="w-14 shrink-0"><span className="block font-semibold">{fmtShortDate(x.kickoff)}</span><span className="block text-xs text-muted">{fmtTime(x.kickoff)}</span></span>
            <Crest team={opp} size={22} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{isHome ? 'vs' : '@'} {opp.name}</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted"><LeagueMark league={x.league} size={14} /><span className="truncate">{x.league.name}</span></span>
            </span>
          </Link>
        )
      })}
    </>
  )
}

function H2HTab({ d }: { d: MatchDetail }) {
  const m = d.match
  const [params, setParams] = useSearchParams()
  const filter = (params.get('h2h') as H2HFilter) || 'all'
  const games = filter === 'venue' ? d.h2h.matches.filter((g) => g.home) : d.h2h.matches
  const rec = summarize(games)
  const setFilter = (f: H2HFilter) => { const p = new URLSearchParams(params); p.set('h2h', f); setParams(p, { replace: true }) }
  return (
    <Wrap>
      <Card className="p-6">
        <CardTitle
          title="Lịch sử đối đầu trực tiếp"
          sub={d.h2h.summary.n ? `${d.h2h.summary.n} lần gặp nhau gần nhất, mọi giải đấu` : 'Hai đội chưa từng gặp nhau trong dữ liệu'}
          right={d.h2h.summary.n ? (
            <div className="flex gap-1 rounded-[10px] border border-line bg-bg p-1" role="group" aria-label="Lọc đối đầu">
              <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')} className={`seg ${filter === 'all' ? 'seg-on' : ''}`}>Tất cả</button>
              <button type="button" aria-pressed={filter === 'venue'} onClick={() => setFilter('venue')} className={`seg ${filter === 'venue' ? 'seg-on' : ''}`}>{m.home.short} sân nhà</button>
            </div>
          ) : undefined}
        />
        {rec.n > 0 && (
          <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-3">
            <div className="rounded-xl border border-line bg-bg px-4 py-3"><span className="sub">{m.home.name} thắng</span><b className="mt-1 block text-2xl">{rec.w}</b></div>
            <div className="rounded-xl border border-line bg-bg px-4 py-3"><span className="sub">Hoà</span><b className="mt-1 block text-2xl">{rec.d}</b></div>
            <div className="rounded-xl border border-line bg-bg px-4 py-3"><span className="sub">{m.away.name} thắng</span><b className="mt-1 block text-2xl">{rec.l}</b></div>
            <div className="rounded-xl border border-line bg-bg px-4 py-3"><span className="sub">Bàn thắng</span><b className="mt-1 block text-2xl">{rec.gf} – {rec.ga}</b></div>
          </div>
        )}
        <RecordBar r={rec} home={m.home.short} away={m.away.short} />
        {games.map((g) => <H2HRow key={g.match_id} g={g} />)}
        {d.h2h.summary.n > 0 && !games.length && <p className="sub">Không có trận nào khớp bộ lọc.</p>}
      </Card>
      <div className="grid items-start gap-5 md:gap-[22px] xl:grid-cols-2">
        {(['home', 'away'] as const).map((s) => (
          <Card key={`up-${s}`} className="p-6">
            <CardTitle title={`Trận sắp tới: ${m[s].name}`} right={<Link to={`/team/${m[s].id}`} className="link-more">Trang đội<ChevronRight size={14} strokeWidth={2} aria-hidden="true" /></Link>} />
            <UpcomingList ms={d.upcoming?.[s] ?? []} teamId={m[s].id} />
          </Card>
        ))}
        {(['home', 'away'] as const).map((s) => (
          <Card key={s} className="p-6">
            <CardTitle title={`Trận gần nhất: ${m[s].name}`} right={<FormRow results={d.recent[s].slice(0, 5).map((g) => g.result)} />} />
            {d.recent[s].length ? d.recent[s].map((g) => <GameRow key={g.match_id} g={g} />) : <p className="sub">Chưa có dữ liệu.</p>}
          </Card>
        ))}
      </div>
    </Wrap>
  )
}

function TableTab({ m }: { m: MatchSummary }) {
  const { data, isLoading } = useStandings(m.league.id, 'all')
  if (isLoading) return <Loading />
  if (!data) return <Empty>Chưa có bảng xếp hạng.</Empty>
  const cols = 'grid grid-cols-[28px_minmax(0,1fr)_32px_32px_32px_32px_44px_40px] items-center gap-2 md:grid-cols-[32px_minmax(0,1fr)_40px_40px_40px_40px_56px_48px_132px]'
  const mine = new Set([m.home.id, m.away.id])
  return (
    <Card className="overflow-hidden">
      <div className="px-6 pb-3 pt-5"><CardTitle title={`Bảng xếp hạng ${data.league.name}`} right={<Link to={`/league/${m.league.id}`} className="link-more">Mở trang giải</Link>} /></div>
      <div className="overflow-x-auto">
        <div className="min-w-[440px]">
          <div className={`${cols} bg-raised px-4 py-2.5 text-[11px] font-semibold text-secondary md:px-6`}>
            <span>#</span><span>Đội</span><span className="text-right">Tr</span><span className="text-right">T</span><span className="text-right">H</span><span className="text-right">B</span><span className="text-right">HS</span><span className="text-right">Đ</span><span className="hidden md:block md:text-right">5 trận</span>
          </div>
          {data.table.map((r) => (
            <Link key={r.team.id} to={`/team/${r.team.id}`}
              className={`${cols} border-t border-line-soft px-4 py-2.5 text-[13px] transition-colors duration-[160ms] hover:bg-raised md:px-6 ${mine.has(r.team.id) ? 'bg-white/[0.07] font-semibold' : ''}`}>
              <span className={mine.has(r.team.id) ? 'text-white' : 'text-muted'}>{r.rank}</span>
              <span className="flex min-w-0 items-center gap-2"><Crest team={r.team} size={20} /><span className="truncate">{r.team.name}</span></span>
              <span className="text-right text-secondary">{r.played}</span>
              <span className="text-right text-secondary">{r.win}</span>
              <span className="text-right text-secondary">{r.draw}</span>
              <span className="text-right text-secondary">{r.lose}</span>
              <span className="text-right text-secondary">{r.gd > 0 ? `+${r.gd}` : r.gd}</span>
              <strong className="text-right">{r.points}</strong>
              <span className="hidden justify-end md:flex"><FormRow results={r.form.slice(-5)} /></span>
            </Link>
          ))}
        </div>
      </div>
    </Card>
  )
}
