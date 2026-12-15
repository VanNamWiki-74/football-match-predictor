import { Fragment, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CalendarDays, ChartPie } from 'lucide-react'
import { useLeagues, useStandings } from '../api'
import { fmtShortDate, fmtTime, matchLink, pct } from '../lib'
import { Card, CardTitle, Crest, ErrorBox, FormChip, LeagueMark, Loading, ProbBar, Stat } from '../components/ui'

const VIEWS = [
  { id: 'all', label: 'Tổng' },
  { id: 'home', label: 'Sân nhà' },
  { id: 'away', label: 'Sân khách' },
]
const ZONE_STYLE = {
  cl: 'bg-white',
  el: 'bg-[#858585]',
  relegation: 'border border-[#B8B8B8] bg-transparent',
} as const
const COLS = 'grid grid-cols-[44px_minmax(180px,1fr)_repeat(4,40px)_64px_48px_44px_128px] items-center gap-2 px-5'

export default function LeaguePage() {
  const id = Number(useParams().id)
  const [venue, setVenue] = useState('all')
  const { data, error, isLoading } = useStandings(id, venue)
  const { data: leagues } = useLeagues()

  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && (
        <>
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-4 p-5 md:p-6">
              <LeagueMark league={data.league} size={60} />
              <div className="flex-[1_1_240px]">
                <p className="sub">{data.league.country}</p>
                <h1 className="page-title mt-0.5">{data.league.name}</h1>
              </div>
              <span className="badge">Mùa {data.league.season}/{(data.league.season + 1) % 100}</span>
            </div>
            <nav aria-label="Giải đấu khác" className="flex overflow-x-auto border-t border-line-soft px-3">
              {leagues?.filter((l) => l.code !== 'INT' || l.id === id).map((l) => (
                <Link key={l.id} to={`/league/${l.id}`} aria-current={l.id === id ? 'page' : undefined} className={`tab ${l.id === id ? 'tab-active' : ''}`}>{l.name}</Link>
              ))}
            </nav>
          </Card>

          <div className="flex flex-wrap items-start gap-5 md:gap-[22px]">
            <Card className="min-w-0 flex-[999_1_640px] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <h2 className="h2">Bảng xếp hạng{data.round ? <span className="font-medium text-secondary"> · Sau {data.round} vòng</span> : ''}</h2>
                <div className="flex gap-1 rounded-[10px] border border-line bg-bg p-1" role="group" aria-label="Phạm vi">
                  {VIEWS.map((v) => (
                    <button key={v.id} type="button" aria-pressed={venue === v.id} onClick={() => setVenue(v.id)} className={`seg ${venue === v.id ? 'seg-on' : ''}`}>{v.label}</button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[860px]">
                  <div className={`${COLS} min-h-9 border-y border-line-soft bg-raised text-[11px] font-semibold text-muted`}>
                    <span>#</span><span>Đội</span><span className="text-right">Tr</span><span className="text-right">T</span><span className="text-right">H</span>
                    <span className="text-right">B</span><span className="text-right">BT:BB</span><span className="text-right">HS</span><span className="text-right">Đ</span><span className="pl-2">Phong độ</span>
                  </div>
                  {!data.table.length && <p className="p-10 text-center text-secondary">Giải này không có bảng xếp hạng (thể thức loại trực tiếp) hoặc chưa có dữ liệu.</p>}
                  {data.table.map((r, i) => (
                    <Fragment key={`${r.group ?? ''}-${r.team.id}`}>
                    {r.group && r.group !== data.table[i - 1]?.group && (
                      <div className="border-b border-line-soft bg-raised px-5 py-2 text-xs font-semibold text-secondary">{r.group}</div>
                    )}
                    <Link to={`/team/${r.team.id}`} title={r.note ?? undefined} className={`${COLS} min-h-[46px] border-b border-line-soft text-[13px] transition-colors duration-[160ms] last:border-b-0 hover:bg-raised`}>
                      <span className="flex items-center gap-2.5">
                        <span className={`h-5 w-1 rounded-sm ${r.zone && venue === 'all' ? ZONE_STYLE[r.zone] : ''}`} />
                        <span className="text-secondary">{r.rank}</span>
                      </span>
                      <span className="flex min-w-0 items-center gap-2.5 font-medium"><Crest team={r.team} size={24} /><span className="truncate">{r.team.name}</span></span>
                      {[r.played, r.win, r.draw, r.lose].map((v, i) => <span key={i} className="text-right text-secondary">{v}</span>)}
                      <span className="text-right text-secondary">{r.gf}:{r.ga}</span>
                      <span className="text-right text-secondary">{r.gd > 0 ? `+${r.gd}` : r.gd}</span>
                      <strong className="text-right text-[15px] font-bold text-white">{r.points}</strong>
                      <span className="flex gap-[3px] pl-2">{r.form.map((f, i) => <FormChip key={i} r={f} size={20} />)}</span>
                    </Link>
                    </Fragment>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line-soft px-5 py-4 text-xs text-secondary">
                <span className="flex items-center gap-2"><span className={`h-4 w-1 rounded-sm ${ZONE_STYLE.cl}`} />Champions League</span>
                <span className="flex items-center gap-2"><span className={`h-4 w-1 rounded-sm ${ZONE_STYLE.el}`} />Europa League</span>
                <span className="flex items-center gap-2"><span className={`h-4 w-1 rounded-sm ${ZONE_STYLE.relegation}`} />Xuống hạng</span>
                <span className="text-muted">T: Thắng · H: Hoà · B: Bại</span>
              </div>
            </Card>

            <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5 md:gap-[22px]">
              <Card className="p-5">
                <CardTitle title="Trận tới · Dự đoán" icon={CalendarDays} sub="Xác suất chủ nhà / hoà / khách" />
                {!data.upcoming.length && <p className="sub">Chưa có lịch thi đấu.</p>}
                {data.upcoming.map((m) => (
                  <Link key={m.id} to={matchLink(m)} className="-mx-2 block rounded-lg border-t border-line-soft px-2 py-3 transition-colors duration-[160ms] hover:bg-raised">
                    <div className="mb-2 flex justify-between gap-2 text-[13px]"><span className="truncate font-semibold">{m.home.name} – {m.away.name}</span><span className="shrink-0 text-muted">{fmtShortDate(m.kickoff)} {fmtTime(m.kickoff)}</span></div>
                    {m.prediction && <ProbBar p={m.prediction} />}
                    {m.prediction && (
                      <div className="mt-1.5 flex justify-between text-[11px] text-muted"><span>{pct(m.prediction.p_home)}%</span><span>{pct(m.prediction.p_draw)}%</span><span>{pct(m.prediction.p_away)}%</span></div>
                    )}
                  </Link>
                ))}
              </Card>
              {!!data.results?.length && (
                <Card className="p-5">
                  <CardTitle title="Kết quả gần đây" icon={CalendarDays} />
                  {data.results.map((m) => (
                    <Link key={m.id} to={matchLink(m)} className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg border-t border-line-soft px-2 py-2.5 text-[13px] transition-colors duration-[160ms] hover:bg-raised">
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="flex items-center gap-2"><Crest team={m.home} size={18} /><span className="truncate">{m.home.name}</span></span>
                        <span className="flex items-center gap-2"><Crest team={m.away} size={18} /><span className="truncate">{m.away.name}</span></span>
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="text-xs text-muted">{fmtShortDate(m.kickoff)}</span>
                        <span className="flex flex-col items-end gap-1 font-bold"><span>{m.score.home}</span><span>{m.score.away}</span></span>
                      </span>
                    </Link>
                  ))}
                </Card>
              )}
              {data.season_stats && (
                <Card className="p-5">
                  <CardTitle title="Thống kê mùa giải" icon={ChartPie} sub={`${data.season_stats.matches} trận đã đấu`} />
                  <div className="grid grid-cols-2 gap-2.5">
                    <Stat label="Bàn/trận" value={data.season_stats.goals_per_match.toFixed(2)} />
                    <Stat label="Chủ nhà thắng" value={`${pct(data.season_stats.home_win)}%`} />
                    <Stat label="Hoà" value={`${pct(data.season_stats.draw)}%`} />
                    <Stat label="Khách thắng" value={`${pct(data.season_stats.away_win)}%`} />
                  </div>
                </Card>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
