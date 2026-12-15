import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ChartPie, ChevronDown, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { useDayMatches, useFeatured, useLiveChannel, useModel } from '../api'
import { addDays, dayLabel, fmtTime, isoDay, matchLink, pct } from '../lib'
import type { LeagueRef, MatchSummary } from '../types'
import { Card, CardTitle, Crest, ErrorBox, Flag, LeagueMark, Loading, MatchStatus, PageHeading, ProbBar, Stat, ViewAll } from '../components/ui'
import LeagueStandingsPanel from '../components/football/LeagueStandingsPanel'

const TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'live', label: 'Đang diễn ra' },
  { id: 'scheduled', label: 'Sắp diễn ra' },
  { id: 'finished', label: 'Đã kết thúc' },
] as const
type Tab = (typeof TABS)[number]['id']

export default function FixturesPage() {
  const [day, setDay] = useState(isoDay(new Date()))
  const [tab, setTab] = useState<Tab>('all')
  const { data, error, isLoading } = useDayMatches(day)
  useLiveChannel('/ws/live', [['matches'], ['leagues']])

  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      <PageHeading title="Lịch thi đấu" sub="Kết quả, trận đang diễn ra và lịch theo ngày, kèm xác suất dự đoán của mô hình." />
      <div className="flex flex-wrap items-start gap-5 md:gap-[22px]">
        <section className="card min-w-0 flex-[999_1_560px] overflow-hidden" aria-label="Trận đấu theo ngày">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
            <h2 className="h2 flex items-center gap-2"><CalendarDays size={20} strokeWidth={1.8} className="text-secondary" aria-hidden="true" />Trận đấu</h2>
            <div className="flex items-center gap-1.5">
              <button type="button" className="icon-btn border border-line bg-raised" aria-label="Ngày trước" onClick={() => setDay(addDays(day, -1))}><ChevronLeft size={18} strokeWidth={2} /></button>
              <label className="btn relative min-w-[150px]">
                {dayLabel(day)}
                <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Chọn ngày" />
              </label>
              <button type="button" className="icon-btn border border-line bg-raised" aria-label="Ngày sau" onClick={() => setDay(addDays(day, 1))}><ChevronRight size={18} strokeWidth={2} /></button>
            </div>
          </div>
          <div className="mt-2 flex overflow-x-auto border-b border-line-soft px-2" role="tablist" aria-label="Lọc trạng thái">
            {TABS.map((t) => {
              const n = t.id === 'all' ? undefined : data?.counts[t.id]
              return (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`tab ${tab === t.id ? 'tab-active' : ''}`}>
                  {t.label}
                  {n != null && <span className="text-xs font-medium text-muted">{n}</span>}
                </button>
              )
            })}
          </div>
          {isLoading && <p className="p-10 text-center text-secondary">Đang tải…</p>}
          {error && <div className="p-4"><ErrorBox error={error} /></div>}
          {data && <MatchGroups groups={data.groups} tab={tab} />}
        </section>
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-5 md:gap-[22px]">
          <LeagueStandingsPanel />
          <FeaturedPicks />
          <ModelCard />
        </div>
      </div>
    </div>
  )
}

const OPEN_BY_DEFAULT = 12

function MatchGroups({ groups, tab }: { groups: { league: LeagueRef; matches: MatchSummary[] }[]; tab: Tab }) {
  const [toggled, setToggled] = useState<Record<number, boolean>>({})
  const [allOpen, setAllOpen] = useState<boolean | null>(null)
  const shown = groups
    .map((g) => ({ ...g, matches: g.matches.filter((m) => tab === 'all' || m.status === tab) }))
    .filter((g) => g.matches.length)
  if (!shown.length) return <p className="p-10 text-center text-secondary">Không có trận đấu nào.</p>
  const isOpen = (g: (typeof shown)[number], i: number) => {
    if (g.league.id in toggled) return toggled[g.league.id]
    if (allOpen != null) return allOpen
    return i < OPEN_BY_DEFAULT || g.matches.some((m) => m.status === 'live')
  }
  const anyClosed = shown.some((g, i) => !isOpen(g, i))
  return (
    <>
      <div className="flex items-center justify-between border-b border-line-soft px-5 py-2 text-xs text-muted">
        <span>{shown.length} giải · {shown.reduce((n, g) => n + g.matches.length, 0)} trận</span>
        <button type="button" className="link-more" onClick={() => { setToggled({}); setAllOpen(anyClosed) }}>
          {anyClosed ? 'Mở tất cả' : 'Thu gọn tất cả'}
        </button>
      </div>
      {shown.map((g, i) => {
        const open = isOpen(g, i)
        const live = g.matches.filter((m) => m.status === 'live').length
        return (
          <div key={g.league.id}>
            <div className="flex items-center gap-2.5 border-b border-line-soft bg-raised px-5 py-2">
              <button type="button" aria-expanded={open} onClick={() => setToggled({ ...toggled, [g.league.id]: !open })}
                className="flex min-w-0 flex-1 items-center gap-2.5 py-0.5 text-left">
                <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className={`shrink-0 text-muted transition-transform duration-[160ms] ${open ? '' : '-rotate-90'}`} />
                <LeagueMark league={g.league} size={20} />
                <Flag src={g.league.flag} />
                <span className="shrink-0 text-xs text-muted">{g.league.country}</span>
                <strong className="min-w-0 truncate text-[13px] font-semibold">{g.league.name}</strong>
                <span className="shrink-0 text-xs text-muted">{g.matches.length}</span>
                {!!live && <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-secondary"><span className="live-dot" aria-hidden="true" />{live}</span>}
              </button>
              <Link to={`/league/${g.league.id}`} className="link-more shrink-0">Bảng xếp hạng<ChevronRight size={14} strokeWidth={2} aria-hidden="true" /></Link>
            </div>
            {open && g.matches.map((m) => <MatchRow key={m.id} m={m} />)}
          </div>
        )
      })}
    </>
  )
}

function MatchRow({ m }: { m: MatchSummary }) {
  const live = m.status === 'live'
  const cta = live ? 'Xem trực tiếp' : m.status === 'scheduled' ? 'Xem phân tích' : 'Chi tiết'
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line-soft px-5 py-3 transition-colors duration-[160ms] last:border-b-0 hover:bg-raised">
      <div className="w-14 shrink-0 text-[13px]"><MatchStatus m={m} /></div>
      <Link to={matchLink(m)} className="flex min-w-0 flex-[1_1_220px] flex-col gap-1.5">
        {(['home', 'away'] as const).map((side) => (
          <div key={side} className="flex items-center gap-2.5">
            <Crest team={m[side]} />
            <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{m[side].name}</span>
            <strong className={`w-5 text-right text-base font-bold ${live ? 'text-white' : ''}`}>{m.score[side] ?? '–'}</strong>
          </div>
        ))}
      </Link>
      <div className="max-w-[240px] flex-[1_1_180px]">{m.prediction && <ProbBar p={m.prediction} labels />}</div>
      <Link to={matchLink(m)} className="btn min-w-[124px]">{cta}<ChevronRight size={16} strokeWidth={2} className="-mr-1 text-secondary" aria-hidden="true" /></Link>
    </div>
  )
}

function FeaturedPicks() {
  const { data } = useFeatured()
  return (
    <Card className="p-5">
      <CardTitle title="Dự đoán nổi bật" icon={Sparkles} />
      {data?.length === 0 && <p className="sub">Chưa có trận sắp diễn ra.</p>}
      {data?.map((f) => {
        const team = f.pick === 'home' ? f.match.home : f.match.away
        return (
          <Link key={f.match.id} to={matchLink(f.match)} className="-mx-2 flex items-center gap-3 rounded-lg border-t border-line-soft px-2 py-3 transition-colors duration-[160ms] hover:bg-raised">
            <Crest team={team} size={28} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold">{f.match.home.name} – {f.match.away.name}</p>
              <p className="sub mt-0.5">{fmtTime(f.match.kickoff)} · {f.match.league.name}</p>
            </div>
            <div className="text-right">
              <p className="text-[22px] font-bold leading-none">{pct(f.probability)}%</p>
              <p className="mt-1 text-[11px] text-muted">{team.short} thắng</p>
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
      <CardTitle title="Hiệu quả mô hình" icon={ChartPie} right={<ViewAll to="/model" label="Chi tiết" />} />
      {data?.available ? (
        <>
          <div className="-mt-1 grid grid-cols-2 gap-3">
            <Stat label="Accuracy (1X2)" value={`${((data.accuracy ?? 0) * 100).toFixed(1)}%`} />
            <Stat label="Log loss" value={(data.log_loss ?? 0).toFixed(3)} />
          </div>
          <p className="sub leading-relaxed">Đánh giá trên mùa {data.details?.dataset.test_season} (tập kiểm thử).</p>
        </>
      ) : (
        <p className="sub">Chưa huấn luyện mô hình. Đang dùng Elo + Poisson làm dự đoán tạm.</p>
      )}
    </Card>
  )
}
