import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLeagues, useStandings } from '../api'
import { fmtShortDate, fmtTime, matchLink, pct } from '../lib'
import { Card, CardTitle, Crest, ErrorBox, FormChip, Loading, ProbBar, Stat } from '../components/ui'

const VIEWS = [
  { id: 'all', label: 'Tổng' },
  { id: 'home', label: 'Sân nhà' },
  { id: 'away', label: 'Sân khách' },
]
const ZONE_COLOR = { cl: '#FFFFFF', el: '#A3A3A3', relegation: '#EF4444' } as const
const COLS = 'grid grid-cols-[44px_minmax(180px,1fr)_repeat(4,40px)_64px_48px_44px_128px] items-center gap-2 px-5'

export default function LeaguePage() {
  const id = Number(useParams().id)
  const [venue, setVenue] = useState('all')
  const { data, error, isLoading } = useStandings(id, venue)
  const { data: leagues } = useLeagues()

  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-6 pb-12 pt-6">
      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && (
        <>
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-4 p-6">
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-xl border border-line bg-bg font-display text-base font-extrabold">{data.league.code}</span>
              <div className="flex-[1_1_240px]">
                <p className="sub font-semibold uppercase tracking-wide">{data.league.country}</p>
                <h1 className="mt-0.5 font-display text-[34px] font-extrabold leading-tight">{data.league.name}</h1>
              </div>
              <span className="text-[13px] text-muted">Mùa {data.league.season}/{(data.league.season + 1) % 100}</span>
            </div>
            <nav aria-label="Giải đấu khác" className="flex flex-wrap gap-1 border-t border-line px-4">
              {leagues?.map((l) => (
                <Link key={l.id} to={`/league/${l.id}`} className={`tab ${l.id === id ? 'tab-active' : ''}`}>{l.name}</Link>
              ))}
            </nav>
          </Card>

          <div className="flex flex-wrap items-start gap-6">
            <Card className="min-w-0 flex-[999_1_640px] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <h2 className="h2">Bảng xếp hạng{data.round ? ` · Sau ${data.round} vòng` : ''}</h2>
                <div className="flex gap-1.5">
                  {VIEWS.map((v) => (
                    <button key={v.id} type="button" onClick={() => setVenue(v.id)} className={`pill ${venue === v.id ? 'pill-on' : 'pill-off'}`}>{v.label}</button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[860px]">
                  <div className={`${COLS} min-h-9 bg-sunken text-[11px] font-semibold text-muted`}>
                    <span>#</span><span>Đội</span><span className="text-center">Tr</span><span className="text-center">T</span><span className="text-center">H</span>
                    <span className="text-center">B</span><span className="text-center">BT:BB</span><span className="text-center">HS</span><span className="text-center">Đ</span><span>Phong độ</span>
                  </div>
                  {data.table.map((r) => (
                    <Link key={r.team.id} to={`/team/${r.team.id}`} className={`${COLS} min-h-[46px] border-t border-line text-[13px] hover:bg-[#1c1c1c]`}>
                      <span className="flex items-center gap-2">
                        <span className="h-5 w-1 rounded-sm" style={{ background: r.zone && venue === 'all' ? ZONE_COLOR[r.zone] : 'transparent' }} />{r.rank}
                      </span>
                      <span className="flex min-w-0 items-center gap-2.5 font-medium"><Crest team={r.team} size={24} /><span className="truncate">{r.team.name}</span></span>
                      {[r.played, r.win, r.draw, r.lose].map((v, i) => <span key={i} className="text-center text-muted">{v}</span>)}
                      <span className="text-center text-muted">{r.gf}:{r.ga}</span>
                      <span className="text-center text-muted">{r.gd > 0 ? `+${r.gd}` : r.gd}</span>
                      <strong className="text-center">{r.points}</strong>
                      <span className="flex gap-[3px]">{r.form.map((f, i) => <FormChip key={i} r={f} size={20} />)}</span>
                    </Link>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-5 border-t border-line px-5 py-4 text-xs text-muted">
                <span className="flex items-center gap-2"><span className="h-4 w-1 rounded-sm bg-white" />Champions League</span>
                <span className="flex items-center gap-2"><span className="h-4 w-1 rounded-sm bg-[#A3A3A3]" />Europa League</span>
                <span className="flex items-center gap-2"><span className="h-4 w-1 rounded-sm bg-live-dot" />Xuống hạng</span>
                <span>T: Thắng · H: Hoà · B: Bại</span>
              </div>
            </Card>

            <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
              <Card className="p-5">
                <CardTitle title="Trận tới · Dự đoán" sub="Xác suất chủ nhà / hoà / khách" />
                {!data.upcoming.length && <p className="sub">Chưa có lịch thi đấu.</p>}
                {data.upcoming.map((m) => (
                  <Link key={m.id} to={matchLink(m)} className="block border-t border-line py-3">
                    <div className="mb-2 flex justify-between gap-2 text-[13px]"><span className="font-semibold">{m.home.name} – {m.away.name}</span><span className="text-muted">{fmtShortDate(m.kickoff)} {fmtTime(m.kickoff)}</span></div>
                    {m.prediction && <ProbBar p={m.prediction} />}
                    {m.prediction && (
                      <div className="mt-1.5 flex justify-between text-[11px] text-muted"><span>{pct(m.prediction.p_home)}%</span><span>{pct(m.prediction.p_draw)}%</span><span>{pct(m.prediction.p_away)}%</span></div>
                    )}
                  </Link>
                ))}
              </Card>
              {data.season_stats && (
                <Card className="p-5">
                  <CardTitle title="Thống kê mùa giải" sub={`${data.season_stats.matches} trận đã đấu`} />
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
