import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveChannel, useMatch } from '../api'
import { fmtDate, fmtShortDate, fmtTime, matchLink, pct, weekday } from '../lib'
import type { FormGame, MatchDetail, MatchEvent, MatchSummary, PredictionFull } from '../types'
import { Card, CardTitle, CompareBars, Crest, ErrorBox, FormChip, FormRow, Loading, ProbBar } from '../components/ui'

export default function MatchPage() {
  const id = Number(useParams().id)
  const { data, error, isLoading } = useMatch(id)
  useLiveChannel(`/ws/matches/${id}`, [['match', id]])
  const [tab, setTab] = useState<'events' | 'analysis'>('events')

  if (isLoading) return <Wrap><Loading /></Wrap>
  if (error || !data) return <Wrap><ErrorBox error={error} /></Wrap>
  const m = data.match
  const started = m.status === 'live' || m.status === 'finished'
  const view = started ? tab : 'analysis'

  return (
    <Wrap>
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-[13px] text-muted">
        <Link to="/">Trang chủ</Link><span>›</span><Link to={`/league/${m.league.id}`}>{m.league.name}</Link><span>›</span>
        <span className="text-white">{m.home.name} – {m.away.name}</span>
      </nav>
      <MatchHeader m={m} />
      {started && (
        <div className="flex gap-1 border-b border-line" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'events'} onClick={() => setTab('events')} className={`tab ${tab === 'events' ? 'tab-active' : ''}`}>Diễn biến</button>
          <button type="button" role="tab" aria-selected={tab === 'analysis'} onClick={() => setTab('analysis')} className={`tab ${tab === 'analysis' ? 'tab-active' : ''}`}>Phân tích trước trận</button>
        </div>
      )}
      {view === 'events' ? <LiveView d={data} /> : <AnalysisView d={data} />}
    </Wrap>
  )
}

const Wrap = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 pb-12 pt-5">{children}</div>
)

function MatchHeader({ m }: { m: MatchSummary }) {
  const d = new Date(m.kickoff)
  const live = m.status === 'live'
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap justify-between gap-2 border-b border-line px-6 py-3.5 text-xs font-semibold text-muted">
        <span className="uppercase">{m.league.country}: {m.league.name}{m.round ? ` · ${m.round}` : ''}</span>
        {live ? <span className="flex items-center gap-2"><span className="live-dot" />Cập nhật trực tiếp</span> : <span>{m.venue ?? ''}</span>}
      </div>
      <div className="flex flex-wrap items-start justify-center gap-x-14 gap-y-6 px-6 py-8">
        <TeamBlock m={m} side="home" />
        <div className="flex flex-col items-center gap-2 pt-3 text-center">
          {m.status === 'scheduled' ? (
            <>
              <span className="font-display text-5xl font-extrabold leading-none">{fmtTime(m.kickoff)}</span>
              <span className="text-[13px] text-muted">{weekday(d)}, {fmtDate(m.kickoff)}</span>
              <span className="mt-1.5 rounded-full border border-line px-3 py-1 text-[11px] font-bold tracking-wider text-muted">CHƯA BẮT ĐẦU</span>
            </>
          ) : (
            <>
              <span className="font-display text-7xl font-extrabold leading-none tracking-wider">{m.score.home} – {m.score.away}</span>
              {live ? (
                <span className="flex items-center gap-2 text-base font-bold text-live"><span className="live-dot" />{m.status_short === 'HT' ? 'Nghỉ giữa hiệp' : `${m.minute}'`}</span>
              ) : (
                <span className="text-sm font-bold text-muted">Kết thúc</span>
              )}
              {m.ht && <span className="sub">Hiệp 1: {m.ht.home} – {m.ht.away}</span>}
            </>
          )}
        </div>
        <TeamBlock m={m} side="away" />
      </div>
    </Card>
  )
}

function TeamBlock({ m, side }: { m: MatchSummary; side: 'home' | 'away' }) {
  const t = m[side]
  return (
    <Link to={`/team/${t.id}`} className="flex w-[220px] flex-col items-center gap-3 text-center">
      <Crest team={t} size={84} />
      <span className="font-display text-2xl font-bold">{t.name}</span>
    </Link>
  )
}

/* ---------------------------------------------------------------- analysis */
function AnalysisView({ d }: { d: MatchDetail }) {
  const m = d.match
  const p = d.prediction
  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        {p ? <ProbabilityCard p={p} m={m} /> : <Card className="p-6"><p className="sub">Chưa có dự đoán cho trận này.</p></Card>}
        {p && <TopScores p={p} />}
        <Card className="p-6"><CardTitle title="So sánh chỉ số trước trận" /><CompareBars rows={d.compare} homeLabel={m.home.name} awayLabel={m.away.name} /></Card>
        {p?.preview_text && <Article text={p.preview_text} />}
      </div>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
        {p && <Factors p={p} m={m} />}
        <FormCard d={d} />
        <H2HCard d={d} />
      </div>
    </div>
  )
}

function ProbabilityCard({ p, m }: { p: PredictionFull; m: MatchSummary }) {
  return (
    <Card className="p-6">
      <CardTitle title="Xác suất kết quả" right={<span className="sub">{p.model} · {fmtShortDate(p.created_at)} {fmtTime(p.created_at)}</span>} />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <div><p className="font-display text-[44px] font-extrabold leading-none">{pct(p.p_home)}%</p><p className="sub mt-1.5">{m.home.name} thắng</p></div>
        <div className="text-center"><p className="font-display text-[44px] font-extrabold leading-none text-muted">{pct(p.p_draw)}%</p><p className="sub mt-1.5">Hoà</p></div>
        <div className="text-right"><p className="font-display text-[44px] font-extrabold leading-none text-muted">{pct(p.p_away)}%</p><p className="sub mt-1.5">{m.away.name} thắng</p></div>
      </div>
      <ProbBar p={p} height={12} />
      <div className="mt-5 flex flex-wrap gap-3">
        <div className="flex flex-[1_1_200px] items-center justify-between rounded-lg border border-line bg-bg px-4 py-3.5">
          <span className="sub">Bàn thắng kỳ vọng (λ)</span>
          <strong className="font-display text-[22px] font-extrabold">{p.expected_home_goals.toFixed(2)} – {p.expected_away_goals.toFixed(2)}</strong>
        </div>
        <div className="flex flex-[1_1_200px] items-center justify-between rounded-lg border border-line bg-bg px-4 py-3.5">
          <span className="sub">Tổng bàn kỳ vọng</span>
          <strong className="font-display text-[22px] font-extrabold">{(p.expected_home_goals + p.expected_away_goals).toFixed(2)}</strong>
        </div>
      </div>
    </Card>
  )
}

function TopScores({ p, current }: { p: PredictionFull; current?: { home: number | null; away: number | null } }) {
  const max = p.top_scores[0]?.p || 1
  return (
    <Card className="p-6">
      <CardTitle title="Top 3 tỉ số khả năng cao nhất" right={<span className="sub">Poisson + điều chỉnh Dixon-Coles</span>} />
      <div className="grid grid-cols-3 gap-3">
        {p.top_scores.map((s, i) => {
          const hit = current && s.home === current.home && s.away === current.away
          return (
            <div key={i} className={`flex flex-col gap-2.5 rounded-xl border bg-bg p-4 ${i === 0 || hit ? 'border-white' : 'border-line'}`}>
              <span className="sub">#{i + 1}{hit && <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-bg">Đang khớp</span>}</span>
              <span className="font-display text-4xl font-extrabold leading-none tracking-wide">{s.home} – {s.away}</span>
              <div className="h-1 overflow-hidden rounded bg-line"><span className={`block h-full ${i === 0 ? 'bg-white' : 'bg-[#A3A3A3]'}`} style={{ width: `${(s.p / max) * 100}%` }} /></div>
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
          <p className="leading-relaxed text-neutral-300">{s.body}</p>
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
          <div className="mb-1.5 flex justify-between gap-2 text-[13px]"><span>{f.label}</span><span className="whitespace-nowrap text-muted">{dir[f.favours]}</span></div>
          <div className="h-1.5 overflow-hidden rounded bg-bg"><span className="block h-full rounded bg-white" style={{ width: `${Math.max(3, f.impact * 100)}%` }} /></div>
        </div>
      ))}
    </Card>
  )
}

function GameRow({ g }: { g: FormGame }) {
  return (
    <Link to={`/match/${g.match_id}`} className="flex items-center gap-2.5 border-t border-line py-2 text-[13px]">
      <FormChip r={g.result} />
      <span className="min-w-0 flex-1 truncate">vs {g.opponent.name} ({g.home ? 'N' : 'K'})</span>
      <span className="sub">{fmtShortDate(g.date)}</span>
      <strong className="w-9 text-right">{g.score}</strong>
    </Link>
  )
}

function FormCard({ d }: { d: MatchDetail }) {
  return (
    <Card className="p-6">
      <CardTitle title="Phong độ 5 trận gần nhất" />
      {(['home', 'away'] as const).map((s) => (
        <div key={s} className="mb-4 last:mb-0">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-bold uppercase text-muted">{d.match[s].name}</p>
            <FormRow results={d.form[s].map((g) => g.result)} />
          </div>
          {d.form[s].map((g) => <GameRow key={g.match_id} g={g} />)}
        </div>
      ))}
    </Card>
  )
}

function H2HCard({ d }: { d: MatchDetail }) {
  const s = d.h2h.summary
  return (
    <Card className="p-6">
      <CardTitle title="Đối đầu (H2H)" sub={s.n ? `${d.match.home.name}: ${s.w} thắng · ${s.d} hoà · ${s.l} thua` : 'Chưa có dữ liệu đối đầu'} />
      {d.h2h.matches.map((g) => (
        <Link key={g.match_id} to={`/match/${g.match_id}`} className="grid grid-cols-[76px_minmax(0,1fr)_44px] items-center gap-2.5 border-t border-line py-2 text-[13px]">
          <span className="text-xs text-muted">{fmtDate(g.date)}</span>
          <span className="truncate">{g.home_team} – {g.away_team}</span>
          <strong className="text-right">{g.score}</strong>
        </Link>
      ))}
    </Card>
  )
}

/* -------------------------------------------------------------------- live */
const ICON: Record<MatchEvent['type'], { cls: string; glyph: string; label: string }> = {
  goal: { cls: 'h-[22px] w-[22px] rounded-full bg-white text-bg text-[11px] font-bold', glyph: 'G', label: 'Bàn thắng' },
  yellow_card: { cls: 'h-[18px] w-[13px] rounded-sm bg-yellow', glyph: '', label: 'Thẻ vàng' },
  red_card: { cls: 'h-[18px] w-[13px] rounded-sm bg-live-dot', glyph: '', label: 'Thẻ đỏ' },
  substitution: { cls: 'h-[22px] w-[22px] rounded-full border border-[#525252] text-xs', glyph: '⇄', label: 'Thay người' },
  corner: { cls: 'h-[22px] w-[22px] rounded-full border border-[#525252] text-[10px]', glyph: 'PG', label: 'Phạt góc' },
}

function EventIcon({ e }: { e: MatchEvent }) {
  const i = ICON[e.type]
  return <span role="img" aria-label={i.label} className={`inline-flex shrink-0 items-center justify-center ${i.cls}`}>{i.glyph}</span>
}

function LiveView({ d }: { d: MatchDetail }) {
  const m = d.match
  const first = d.events.filter((e) => e.minute <= 45)
  const second = d.events.filter((e) => e.minute > 45)
  const showSecond = m.status === 'finished' || (m.minute ?? 0) > 45 || m.status_short === '2H'
  const goals = (evs: MatchEvent[], side: 'home' | 'away') => evs.filter((e) => e.type === 'goal' && e.side === side).length
  return (
    <div className="flex flex-wrap items-start gap-6">
      <Card className="min-w-0 flex-[999_1_560px] p-6">
        <CardTitle title="Diễn biến trận đấu" right={<span className="sub">Tự động cập nhật, không cần tải lại trang</span>} />
        <HalfDivider label="Hiệp 1" score={`${goals(first, 'home')} – ${goals(first, 'away')}`} />
        {first.map((e) => <EventRow key={e.id} e={e} />)}
        {showSecond && (
          <>
            <HalfDivider label="Hiệp 2" score={`${m.score.home} – ${m.score.away}`} />
            {second.map((e) => <EventRow key={e.id} e={e} />)}
          </>
        )}
        {!d.events.length && <p className="sub py-6 text-center">Chưa có sự kiện nào.</p>}
        <div className="mt-4 flex flex-wrap gap-4 border-t border-line pt-4 text-xs text-muted">
          {(['goal', 'yellow_card', 'red_card', 'substitution'] as const).map((t) => (
            <span key={t} className="flex items-center gap-1.5"><EventIcon e={{ type: t } as MatchEvent} />{ICON[t].label}</span>
          ))}
        </div>
      </Card>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
        {d.prediction && <PredVsActual p={d.prediction} m={m} />}
        <Card className="p-6"><CardTitle title="So sánh chỉ số" /><CompareBars rows={d.compare} homeLabel={m.home.short} awayLabel={m.away.short} /></Card>
        {!!d.other_live.length && (
          <Card className="p-6">
            <CardTitle title="Trận khác đang diễn ra" />
            {d.other_live.map((o) => (
              <Link key={o.id} to={matchLink(o)} className="flex items-center gap-3 border-t border-line py-2.5 text-[13px]">
                <span className="w-10 font-bold text-live">{o.status_short === 'HT' ? 'Nghỉ' : `${o.minute}'`}</span>
                <span className="min-w-0 flex-1 truncate">{o.home.name} – {o.away.name}</span>
                <strong>{o.score.home} – {o.score.away}</strong>
              </Link>
            ))}
          </Card>
        )}
      </div>
    </div>
  )
}

const HalfDivider = ({ label, score }: { label: string; score: string }) => (
  <div className="my-3 flex justify-between rounded-lg border border-line bg-bg px-3.5 py-2 text-xs font-bold text-muted"><span>{label}</span><span>{score}</span></div>
)

function EventRow({ e }: { e: MatchEvent }) {
  const body = (
    <div className={`flex items-center gap-2.5 ${e.side === 'home' ? 'flex-row-reverse text-right' : ''}`}>
      <EventIcon e={e} />
      <div>
        <p className="text-[13px] font-semibold">{e.player ?? '—'}</p>
        {e.detail && <p className="sub mt-0.5">{e.detail}</p>}
      </div>
    </div>
  )
  return (
    <div className="grid min-h-[52px] grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)] items-center">
      <div className="flex justify-end">{e.side === 'home' && body}</div>
      <div className="relative flex items-center justify-center self-stretch">
        <span className="absolute inset-y-0 left-1/2 border-l border-line" />
        <span className="relative rounded-full border border-line bg-card px-2 py-0.5 text-xs font-bold">{e.minute}{e.extra ? `+${e.extra}` : ''}'</span>
      </div>
      <div className="flex">{e.side === 'away' && body}</div>
    </div>
  )
}

function PredVsActual({ p, m }: { p: PredictionFull; m: MatchSummary }) {
  return (
    <Card className="p-6">
      <CardTitle title="Dự đoán trước trận" sub="So với diễn biến thực tế" />
      <div className="mb-2.5 grid grid-cols-3 gap-2">
        <div><p className="font-display text-[28px] font-extrabold">{pct(p.p_home)}%</p><p className="sub truncate">{m.home.name}</p></div>
        <div className="text-center"><p className="font-display text-[28px] font-extrabold text-muted">{pct(p.p_draw)}%</p><p className="sub">Hoà</p></div>
        <div className="text-right"><p className="font-display text-[28px] font-extrabold text-muted">{pct(p.p_away)}%</p><p className="sub truncate">{m.away.name}</p></div>
      </div>
      <ProbBar p={p} height={8} />
      <p className="sub mb-2 mt-4">Top 3 tỉ số dự đoán</p>
      <div className="flex flex-col gap-1.5">
        {p.top_scores.map((s, i) => {
          const hit = s.home === m.score.home && s.away === m.score.away
          return (
            <div key={i} className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-[13px] ${hit ? 'border-white' : 'border-line'}`}>
              <span className={hit ? 'font-bold' : ''}>
                {s.home} – {s.away}
                {hit && <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-bg">{m.status === 'live' ? 'Đang khớp' : 'Chính xác'}</span>}
              </span>
              <span className={hit ? '' : 'text-muted'}>{(s.p * 100).toFixed(1)}%</span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
