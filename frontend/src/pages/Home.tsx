import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDayMatches, useFeatured, useLeagues, useLiveChannel, useModel, useStandings } from '../api'
import { addDays, dayLabel, fmtTime, isoDay, matchLink, pct, statusLabel } from '../lib'
import type { MatchSummary } from '../types'
import { Card, CardTitle, Crest, ErrorBox, Loading, ProbBar, Stat } from '../components/ui'

const TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'live', label: 'Đang diễn ra' },
  { id: 'scheduled', label: 'Sắp diễn ra' },
  { id: 'finished', label: 'Đã kết thúc' },
] as const
type Tab = (typeof TABS)[number]['id']

export default function Home() {
  const [day, setDay] = useState(isoDay(new Date()))
  const [tab, setTab] = useState<Tab>('all')
  const { data, error, isLoading } = useDayMatches(day)
  useLiveChannel('/ws/live', [['matches'], ['leagues']])

  return (
    <div className="mx-auto flex max-w-[1440px] flex-wrap items-start gap-6 p-6">
      <Sidebar />
      <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <Hero />
        <div className="flex flex-wrap items-start gap-6">
          <section className="card min-w-0 flex-[999_1_560px] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div className="flex flex-wrap gap-1.5" role="tablist">
                {TABS.map((t) => (
                  <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`pill ${tab === t.id ? 'pill-on' : 'pill-off'}`}>
                    {t.label}
                    {t.id === 'live' && !!data?.counts.live && <span className="rounded-full bg-live-dot px-1.5 text-[11px] text-white">{data.counts.live}</span>}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" className="btn px-2.5" aria-label="Ngày trước" onClick={() => setDay(addDays(day, -1))}>‹</button>
                <label className="btn relative">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
                  {dayLabel(day)}
                  <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Chọn ngày" />
                </label>
                <button type="button" className="btn px-2.5" aria-label="Ngày sau" onClick={() => setDay(addDays(day, 1))}>›</button>
              </div>
            </div>
            {isLoading && <p className="p-10 text-center text-muted">Đang tải…</p>}
            {error && <div className="p-4"><ErrorBox error={error} /></div>}
            {data && <MatchGroups groups={data.groups} tab={tab} />}
          </section>
          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
            <MiniStandings />
            <FeaturedPicks />
            <ModelCard />
          </div>
        </div>
      </main>
    </div>
  )
}

function Sidebar() {
  const { data: leagues } = useLeagues()
  const live = leagues?.reduce((s, l) => s + (l.live_count ?? 0), 0) ?? 0
  return (
    <aside aria-label="Giải đấu" className="flex flex-[1_1_200px] flex-col gap-1">
      <p className="mb-2 ml-3 text-xs font-semibold uppercase tracking-wider text-muted">Giải đấu</p>
      <Link to="/" className="flex min-h-10 items-center gap-2.5 rounded-lg border border-line bg-card px-3 text-[13px] font-medium">
        <Code code="ALL" />Tất cả giải đấu
      </Link>
      {leagues?.map((l) => (
        <Link key={l.id} to={`/league/${l.id}`} className="flex min-h-10 items-center gap-2.5 rounded-lg border border-transparent px-3 text-[13px] font-medium text-muted hover:text-white">
          <Code code={l.code} />{l.name}
          {!!l.live_count && <span className="live-dot ml-auto" />}
        </Link>
      ))}
      <div className="card mt-4 flex flex-col gap-2 p-4">
        <p className="sub">Trận đang diễn ra</p>
        <p className="font-display text-3xl font-extrabold">{live}</p>
        <Link to="/live" className="text-[13px] font-semibold">Xem tất cả →</Link>
      </div>
    </aside>
  )
}

const Code = ({ code }: { code: string }) => (
  <span className="inline-flex h-5 w-[30px] shrink-0 items-center justify-center rounded bg-line text-[9px] font-bold text-white">{code}</span>
)

function Hero() {
  return (
    <section className="card relative flex min-h-[210px] flex-col justify-center gap-3.5 overflow-hidden p-10">
      <svg aria-hidden="true" viewBox="0 0 420 260" fill="none" stroke="#fff" strokeWidth="2" className="absolute -right-8 -top-2.5 h-[115%] opacity-[.12]">
        <rect x="10" y="10" width="400" height="240" rx="4" /><line x1="210" y1="10" x2="210" y2="250" /><circle cx="210" cy="130" r="48" />
        <rect x="10" y="65" width="70" height="130" /><rect x="10" y="100" width="26" height="60" /><rect x="340" y="65" width="70" height="130" /><rect x="384" y="100" width="26" height="60" />
      </svg>
      <span className="self-start rounded-full border border-line px-3 py-1 text-[11px] font-bold tracking-wider text-muted">DỰ ĐOÁN BẰNG MACHINE LEARNING</span>
      <h1 className="max-w-[640px] font-display text-5xl font-extrabold italic leading-none">Phân tích &amp; dự đoán trận đấu</h1>
      <p className="max-w-[520px] text-[15px] leading-relaxed text-muted">Tỉ số trực tiếp, xác suất thắng – hoà – thua và 3 tỉ số khả năng cao nhất cho từng trận.</p>
      <div className="mt-1 flex flex-wrap gap-2.5">
        <Link to="/live" className="btn-primary">Xem trận đang diễn ra →</Link>
        <Link to="/model" className="btn min-h-11">Mô hình dự đoán hoạt động thế nào</Link>
      </div>
    </section>
  )
}

function MatchGroups({ groups, tab }: { groups: { league: { id: number; code: string; country: string; name: string }; matches: MatchSummary[] }[]; tab: Tab }) {
  const shown = groups
    .map((g) => ({ ...g, matches: g.matches.filter((m) => tab === 'all' || m.status === tab) }))
    .filter((g) => g.matches.length)
  if (!shown.length) return <p className="p-10 text-center text-muted">Không có trận đấu nào.</p>
  return (
    <>
      {shown.map((g) => (
        <div key={g.league.id}>
          <div className="flex items-center gap-2.5 border-b border-line bg-sunken px-5 py-2.5">
            <Code code={g.league.code} />
            <span className="text-xs font-semibold uppercase text-muted">{g.league.country}:</span>
            <strong className="text-[13px]">{g.league.name}</strong>
            <Link to={`/league/${g.league.id}`} className="ml-auto text-xs text-muted hover:text-white">Bảng xếp hạng</Link>
          </div>
          {g.matches.map((m) => <MatchRow key={m.id} m={m} />)}
        </div>
      ))}
    </>
  )
}

function MatchRow({ m }: { m: MatchSummary }) {
  const live = m.status === 'live'
  const cta = live ? 'Xem trực tiếp' : m.status === 'scheduled' ? 'Xem phân tích' : 'Chi tiết'
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line px-5 py-3">
      <div className="w-14 shrink-0 text-[13px]">
        {live ? (
          <span className="flex items-center gap-1.5 font-bold text-live"><span className="live-dot" />{statusLabel(m)}</span>
        ) : (
          <span className="font-semibold text-muted">{statusLabel(m)}</span>
        )}
      </div>
      <Link to={matchLink(m)} className="flex min-w-0 flex-[1_1_220px] flex-col gap-1.5">
        {(['home', 'away'] as const).map((side) => (
          <div key={side} className="flex items-center gap-2.5">
            <Crest team={m[side]} />
            <span className="min-w-0 flex-1 truncate">{m[side].name}</span>
            <strong className={`w-4 text-right text-[15px] ${live ? 'text-live' : ''}`}>{m.score[side] ?? '–'}</strong>
          </div>
        ))}
      </Link>
      <div className="max-w-[240px] flex-[1_1_180px]">{m.prediction && <ProbBar p={m.prediction} labels />}</div>
      <Link to={matchLink(m)} className="btn min-w-[120px]">{cta}</Link>
    </div>
  )
}

function MiniStandings() {
  const { data: leagues } = useLeagues()
  const [lid, setLid] = useState<number | null>(null)
  const leagueId = lid ?? leagues?.[0]?.id ?? 0
  const { data } = useStandings(leagueId, 'all')
  return (
    <Card className="p-5">
      <CardTitle title="Bảng xếp hạng" right={<Link to={`/league/${leagueId}`} className="text-xs text-muted">Xem tất cả →</Link>} />
      <div className="mb-3 flex gap-1 border-b border-line">
        {leagues?.map((l) => (
          <button key={l.id} type="button" onClick={() => setLid(l.id)} className={`px-2.5 py-2 text-xs font-semibold ${l.id === leagueId ? 'text-white shadow-[inset_0_-2px_0_#fff]' : 'text-muted'}`}>
            {l.name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[20px_minmax(0,1fr)_28px_36px_28px] gap-2.5 pb-2 text-[11px] text-muted">
        <span>#</span><span>Đội</span><span className="text-right">Tr</span><span className="text-right">HS</span><span className="text-right">Đ</span>
      </div>
      {data?.table.slice(0, 5).map((r) => (
        <Link key={r.team.id} to={`/team/${r.team.id}`} className="grid grid-cols-[20px_minmax(0,1fr)_28px_36px_28px] items-center gap-2.5 border-t border-line py-2 text-[13px]">
          <span className="text-muted">{r.rank}</span>
          <span className="flex min-w-0 items-center gap-2"><Crest team={r.team} size={20} /><span className="truncate">{r.team.name}</span></span>
          <span className="text-right text-muted">{r.played}</span>
          <span className="text-right text-muted">{r.gd > 0 ? `+${r.gd}` : r.gd}</span>
          <strong className="text-right">{r.points}</strong>
        </Link>
      ))}
    </Card>
  )
}

function FeaturedPicks() {
  const { data } = useFeatured()
  return (
    <Card className="p-5">
      <CardTitle title="Dự đoán nổi bật" />
      {data?.length === 0 && <p className="sub">Chưa có trận sắp diễn ra.</p>}
      {data?.map((f) => {
        const team = f.pick === 'home' ? f.match.home : f.match.away
        return (
          <Link key={f.match.id} to={matchLink(f.match)} className="flex items-center gap-3 border-t border-line py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold">{f.match.home.name} – {f.match.away.name}</p>
              <p className="sub mt-1">{fmtTime(f.match.kickoff)} · {f.match.league.name}</p>
            </div>
            <div className="text-right">
              <p className="font-display text-[22px] font-extrabold">{pct(f.probability)}%</p>
              <p className="text-[11px] text-muted">{team.name} thắng</p>
            </div>
          </Link>
        )
      })}
    </Card>
  )
}

function ModelCard() {
  const { data, isLoading, error } = useModel()
  if (isLoading) return <Loading />
  if (error) return <ErrorBox error={error} />
  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="h2">Hiệu quả mô hình</h2>
      {data?.available ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Accuracy (1X2)" value={`${((data.accuracy ?? 0) * 100).toFixed(1)}%`} />
            <Stat label="Log loss" value={(data.log_loss ?? 0).toFixed(3)} />
          </div>
          <p className="sub leading-relaxed">Đánh giá trên mùa {data.details?.dataset.test_season} (tập kiểm thử).</p>
        </>
      ) : (
        <p className="sub">Chưa huấn luyện mô hình. Đang dùng Elo + Poisson làm dự đoán tạm.</p>
      )}
      <Link to="/model" className="text-[13px] font-semibold">Xem chi tiết mô hình →</Link>
    </Card>
  )
}
