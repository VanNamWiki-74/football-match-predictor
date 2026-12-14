import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, Newspaper, Play, Radio, Star } from 'lucide-react'
import { useDayMatches, useLiveChannel, useNews, useScorers, useSystem, useUpcoming } from '../api'
import { fmtShortDate, fmtTime, isoDay, matchLink, relTime } from '../lib'
import type { MatchSummary, ScorerRow } from '../types'
import heroBg from '../assets/backgrounds/hero-stadium-player.webp'
import { Card, CardTitle, Crest, ErrorBox, MatchStatus, ViewAll } from '../components/ui'
import LeagueStandingsPanel from '../components/football/LeagueStandingsPanel'
import PreviewThumb from '../components/football/PreviewThumb'

export default function Home() {
  useLiveChannel('/ws/live', [['matches'], ['leagues'], ['scorers']])
  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      <Hero />
      <div className="grid items-start gap-5 md:gap-[22px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5 md:gap-[22px]">
          <LiveMatches />
          <div className="grid items-start gap-5 md:gap-[22px] lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <UpcomingMatches />
            <TopScorers />
          </div>
        </div>
        <div className="grid min-w-0 items-start gap-5 md:grid-cols-2 md:gap-[22px] xl:grid-cols-1">
          <LeagueStandingsPanel />
          <LatestNews />
        </div>
      </div>
    </div>
  )
}

function Hero() {
  return (
    <section
      className="relative flex min-h-[200px] items-center overflow-hidden rounded-2xl border border-line bg-deep bg-cover bg-[position:72%_center] px-6 py-8 shadow-[0_8px_24px_rgba(0,0,0,.20)] md:min-h-[240px] md:px-10"
      style={{ backgroundImage: `linear-gradient(90deg, rgba(0,0,0,.88), rgba(0,0,0,.45) 55%, rgba(0,0,0,.12)), linear-gradient(0deg, rgba(0,0,0,.25), rgba(0,0,0,.12)), url(${heroBg})` }}
    >
      <div className="relative flex max-w-[560px] flex-col items-start gap-3">
        <h1 className="text-[34px] font-extrabold italic leading-[1.05] tracking-tight md:text-[50px]">Live Football Scores</h1>
        <p className="text-[15px] leading-relaxed text-secondary md:text-base">Tỉ số trực tiếp, lịch thi đấu và dự đoán kết quả bằng Machine Learning.</p>
        <Link to="/live" className="btn-primary mt-2 rounded-full">Xem trận đang diễn ra<ArrowRight size={16} strokeWidth={2} aria-hidden="true" /></Link>
      </div>
    </section>
  )
}

function LiveMatches() {
  const { data, error, isLoading } = useDayMatches(isoDay(new Date()))
  const { data: sys } = useSystem()
  const live = data?.groups.flatMap((g) => g.matches).filter((m) => m.status === 'live') ?? []
  return (
    <Card className="overflow-hidden">
      <div className="px-5 pt-5"><CardTitle title="Trận đang diễn ra" icon={Radio} sub={sys?.demo_mode ? 'Dữ liệu mô phỏng (chế độ demo)' : undefined} right={<ViewAll to="/live" />} /></div>
      {isLoading && <p className="px-5 pb-6 text-secondary">Đang tải…</p>}
      {error && <div className="px-5 pb-5"><ErrorBox error={error} /></div>}
      {data && !live.length && (
        <div className="mx-5 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-soft bg-bg px-4 py-4">
          <p className="text-[13px] text-secondary">Hiện không có trận nào đang diễn ra.</p>
          <Link to="/fixtures" className="link-more">Xem lịch thi đấu hôm nay<ArrowRight size={14} strokeWidth={2} aria-hidden="true" /></Link>
        </div>
      )}
      {!!live.length && <div className="pb-2">{live.map((m) => <LiveRow key={m.id} m={m} />)}</div>}
    </Card>
  )
}

function LiveRow({ m }: { m: MatchSummary }) {
  return (
    <Link to={matchLink(m)} className="block border-t border-line-soft px-5 py-2 text-[13px] transition-colors duration-[160ms] hover:bg-raised">
      <span className="flex items-center gap-3 md:hidden">
        <MatchStatus m={m} className="w-11 shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(['home', 'away'] as const).map((s) => (
            <span key={s} className="flex items-center gap-2.5">
              <Crest team={m[s]} size={22} /><span className="min-w-0 flex-1 truncate font-medium">{m[s].name}</span>
              <strong className="text-base font-bold">{m.score[s]}</strong>
            </span>
          ))}
        </span>
      </span>
      <span className="hidden min-h-[36px] grid-cols-[56px_minmax(0,1fr)_76px_minmax(0,1fr)_112px_32px] items-center gap-3 md:grid">
        <MatchStatus m={m} />
        <span className="flex min-w-0 items-center gap-2.5"><Crest team={m.home} size={26} /><span className="truncate text-sm font-medium">{m.home.name}</span></span>
        <span className="text-center text-[22px] font-bold leading-none tracking-tight">{m.score.home} - {m.score.away}</span>
        <span className="flex min-w-0 items-center gap-2.5"><Crest team={m.away} size={26} /><span className="truncate text-sm font-medium">{m.away.name}</span></span>
        <span className="badge justify-self-start">{m.league.name}</span>
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-hover text-white" aria-hidden="true"><Play size={14} strokeWidth={2} /></span>
      </span>
    </Link>
  )
}

function UpcomingMatches() {
  const { data } = useUpcoming(5)
  const cols = 'grid grid-cols-[48px_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[48px_minmax(0,1fr)_84px]'
  return (
    <Card className="p-5">
      <CardTitle title="Trận sắp diễn ra" icon={CalendarDays} right={<ViewAll to="/fixtures" />} />
      <div className={`${cols} pb-2 text-[11px] text-muted`}>
        <span>Thời gian</span><span className="text-center">Trận đấu</span><span className="hidden sm:block">Giải</span>
      </div>
      {data?.length === 0 && <p className="sub border-t border-line-soft pt-3">Chưa có lịch thi đấu sắp tới.</p>}
      {data?.map((m) => (
        <Link key={m.id} to={matchLink(m)} className={`${cols} -mx-2 rounded-lg border-t border-line-soft px-2 py-2 text-[13px] transition-colors duration-[160ms] hover:bg-raised`}>
          <span className="flex flex-col leading-tight"><span className="font-semibold">{fmtTime(m.kickoff)}</span><span className="text-[11px] text-muted">{fmtShortDate(m.kickoff)}</span></span>
          <span className="flex min-w-0 items-center justify-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-right font-medium">{m.home.name}</span>
            <Crest team={m.home} size={20} />
            <span className="px-0.5 text-[11px] text-muted">vs</span>
            <Crest team={m.away} size={20} />
            <span className="min-w-0 flex-1 truncate font-medium">{m.away.name}</span>
          </span>
          <span className="hidden truncate text-xs text-secondary sm:block">{m.league.name}</span>
        </Link>
      ))}
    </Card>
  )
}

function Avatar({ row }: { row: ScorerRow }) {
  if (row.photo) return <img src={row.photo} alt="" loading="lazy" className="h-8 w-8 shrink-0 rounded-full border border-line object-cover grayscale-[15%]" />
  const initials = row.player.split(/[\s.]+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase()
  return <span aria-hidden="true" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-field-line bg-hover text-[11px] font-bold text-chip">{initials}</span>
}

function TopScorers() {
  const { data } = useScorers(5)
  const cols = 'grid grid-cols-[18px_minmax(0,1fr)_32px_36px] items-center gap-2.5'
  return (
    <Card className="p-5">
      <CardTitle title="Vua phá lưới" icon={Star} />
      <div className={`${cols} pb-2 text-[11px] text-muted`}><span>#</span><span>Cầu thủ</span><span className="text-center">Đội</span><span className="text-right">Bàn</span></div>
      {data && !data.rows.length && <p className="sub border-t border-line-soft pt-3">Chưa có dữ liệu bàn thắng.</p>}
      {data?.rows.map((r, i) => (
        <div key={`${r.player}-${r.team?.id ?? i}`} className={`${cols} border-t border-line-soft py-2 text-[13px]`}>
          <span className="text-muted">{i + 1}</span>
          <span className="flex min-w-0 items-center gap-2.5"><Avatar row={r} /><span className="truncate font-medium">{r.player}</span></span>
          <span className="flex justify-center">{r.team && <Link to={`/team/${r.team.id}`} aria-label={r.team.name}><Crest team={r.team} size={20} /></Link>}</span>
          <strong className="text-right text-[15px] font-bold">{r.goals}</strong>
        </div>
      ))}
      {data?.source === 'events' && !!data.rows.length && <p className="sub mt-3">Tính từ các bàn thắng hệ thống đã ghi nhận.</p>}
    </Card>
  )
}

function LatestNews() {
  const { data } = useNews(3)
  return (
    <Card className="p-5">
      <CardTitle title="Nhận định mới" icon={Newspaper} right={<ViewAll to="/news" />} />
      {data?.length === 0 && <p className="sub">Chưa có bài nhận định.</p>}
      <div className="flex flex-col gap-1">
        {data?.map((n) => (
          <Link key={n.id} to={matchLink(n.match)} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-[160ms] hover:bg-raised">
            <PreviewThumb m={n.match} />
            <span className="min-w-0">
              <span className="line-clamp-2 text-[13px] font-semibold leading-snug">{n.title}</span>
              <span className="sub mt-1 block">{relTime(n.created_at)}</span>
            </span>
          </Link>
        ))}
      </div>
    </Card>
  )
}
