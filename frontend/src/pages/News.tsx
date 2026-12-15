import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, CircleCheck, CircleX, History } from 'lucide-react'
import { useNewsLeagues, useNewsPage } from '../api'
import { fmtShortDate, fmtTime, matchLink, relTime } from '../lib'
import type { NewsItem } from '../types'
import { ErrorBox, LeagueMark, Loading, PageHeading } from '../components/ui'
import PreviewThumb from '../components/football/PreviewThumb'

const TABS = [
  { id: 'upcoming', label: 'Sắp diễn ra' },
  { id: 'finished', label: 'Đã diễn ra' },
] as const
type Tab = (typeof TABS)[number]['id']
const PAGE = 20
const OUTCOME = { home: 'Chủ nhà thắng', draw: 'Hoà', away: 'Khách thắng' }

export default function NewsPage() {
  const [tab, setTab] = useState<Tab>('upcoming')
  const [league, setLeague] = useState<number | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const { data, error, isLoading, isFetching } = useNewsPage(tab, league, limit)
  const { data: leagues } = useNewsLeagues()
  const reset = (fn: () => void) => { fn(); setLimit(PAGE) }
  const items = data?.items ?? []
  const graded = items.filter((n) => n.verdict)
  const correct = graded.filter((n) => n.verdict?.correct).length

  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      <PageHeading title="Nhận định trước trận" sub="Bài phân tích được hệ thống tạo tự động từ dữ liệu thống kê và kết quả dự đoán của mô hình." />
      <div className="card overflow-hidden">
        <div className="flex overflow-x-auto border-b border-line-soft px-2" role="tablist" aria-label="Loại nhận định">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => reset(() => setTab(t.id))} className={`tab ${tab === t.id ? 'tab-active' : ''}`}>
              {t.label}
              {tab === t.id && data && <span className="text-xs font-medium text-muted">{data.total}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-3">
          <button type="button" aria-pressed={league == null} onClick={() => reset(() => setLeague(null))} className={`seg ${league == null ? 'seg-on' : ''}`}>Tất cả giải</button>
          {leagues?.map((l) => (
            <button key={l.id} type="button" aria-pressed={league === l.id} onClick={() => reset(() => setLeague(l.id))} className={`seg flex items-center gap-1.5 ${league === l.id ? 'seg-on' : ''}`}>
              <LeagueMark league={l} size={16} />{l.name}
            </button>
          ))}
        </div>
        {tab === 'finished' && graded.length > 0 && (
          <p className="border-t border-line-soft px-5 py-3 text-[13px] text-secondary">
            Trong {graded.length} bài đang hiển thị, mô hình chọn đúng kết quả <strong className="text-white">{correct}</strong> trận ({Math.round((correct / graded.length) * 100)}%).
            Bài gắn nhãn <em>hồi cứu</em> được tạo sau khi trận đã đá, nhưng mô hình chỉ dùng dữ liệu có trước giờ bóng lăn.
          </p>
        )}
      </div>

      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && !items.length && <div className="card p-10 text-center text-secondary">Chưa có bài nhận định nào.</div>}
      <div className="grid gap-4 xl:grid-cols-2">
        {items.map((n) => <NewsCard key={n.id} n={n} />)}
      </div>
      {data && items.length < data.total && (
        <button type="button" className="btn mx-auto min-w-[180px]" disabled={isFetching} onClick={() => setLimit(limit + PAGE)}>
          {isFetching ? 'Đang tải…' : `Xem thêm (${data.total - items.length})`}
        </button>
      )}
    </div>
  )
}

function NewsCard({ n }: { n: NewsItem }) {
  const m = n.match
  const v = n.verdict
  return (
    <Link to={matchLink(m)} className="card group flex gap-4 p-4 transition-colors duration-[160ms] hover:border-[#3a3a3a] hover:bg-raised md:p-5">
      <PreviewThumb m={m} className="h-20 w-[120px] md:h-24 md:w-[150px]" />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-center gap-2 text-xs text-muted"><LeagueMark league={m.league} size={16} />{m.league.name} · {fmtShortDate(m.kickoff)} {fmtTime(m.kickoff)}</span>
        <span className="text-[15px] font-semibold leading-snug">{n.title}</span>
        {v ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
            <strong className="text-white">{m.score.home} – {m.score.away}</strong>
            <span className={`flex items-center gap-1 ${v.correct ? 'text-white' : 'text-secondary'}`}>
              {v.correct ? <CircleCheck size={15} strokeWidth={2} aria-hidden="true" /> : <CircleX size={15} strokeWidth={2} aria-hidden="true" />}
              {v.correct ? 'Dự đoán đúng' : 'Dự đoán sai'} · chọn {OUTCOME[v.pick]}
            </span>
            {v.score_in_top3 && <span className="badge">Trúng tỉ số Top 3</span>}
          </span>
        ) : (
          <span className="line-clamp-2 text-[13px] leading-relaxed text-secondary">{n.excerpt}</span>
        )}
        <span className="mt-auto flex items-center justify-between pt-1 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            {n.retro && <><History size={13} strokeWidth={2} aria-hidden="true" />Hồi cứu ·</>}
            {n.retro ? ` ${fmtShortDate(m.kickoff)}` : relTime(n.created_at)}
          </span>
          <span className="link-more group-hover:text-white">Đọc bài<ChevronRight size={14} strokeWidth={2} aria-hidden="true" /></span>
        </span>
      </span>
    </Link>
  )
}
