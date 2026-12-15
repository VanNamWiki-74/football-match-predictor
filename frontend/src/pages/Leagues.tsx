import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Search } from 'lucide-react'
import { useLeaguesAll } from '../api'
import { ErrorBox, Flag, LeagueMark, Loading, PageHeading } from '../components/ui'

export default function LeaguesPage() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const { data, error, isLoading } = useLeaguesAll(q)
  const searching = q.trim().length > 0
  const total = data?.reduce((n, c) => n + c.leagues.length, 0) ?? 0

  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      <PageHeading title="Tất cả giải đấu" sub="Danh sách giải đấu API-Football đang cung cấp, nhóm theo quốc gia. Chọn một giải để xem lịch, kết quả và bảng xếp hạng." />
      <div className="card flex items-center gap-2.5 px-4">
        <Search size={18} strokeWidth={1.8} className="text-muted" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm giải hoặc quốc gia…" aria-label="Tìm giải đấu"
          className="min-h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
        {data && <span className="text-xs text-muted">{total} giải · {data.length} quốc gia</span>}
      </div>
      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data?.length === 0 && <div className="card p-10 text-center text-secondary">Không tìm thấy giải nào.</div>}
      <div className="card overflow-hidden">
        {data?.map((c, i) => {
          const isOpen = searching || (open[c.country] ?? i < 6)
          const live = c.leagues.reduce((n, l) => n + (l.live_count ?? 0), 0)
          return (
            <div key={c.country} className="border-b border-line-soft last:border-b-0">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [c.country]: !isOpen })}
                className="flex min-h-12 w-full items-center gap-3 px-5 text-left transition-colors duration-[160ms] hover:bg-raised">
                <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className={`text-muted transition-transform duration-[160ms] ${isOpen ? '' : '-rotate-90'}`} />
                <Flag src={c.flag} size={20} />
                <strong className="flex-1 text-[14px] font-semibold">{c.country}</strong>
                {!!live && <span className="flex items-center gap-1 text-[11px] font-semibold text-secondary"><span className="live-dot" aria-hidden="true" />{live}</span>}
                <span className="text-xs text-muted">{c.leagues.length} giải</span>
              </button>
              {isOpen && (
                <div className="grid gap-px bg-line-soft pb-px sm:grid-cols-2 xl:grid-cols-3">
                  {c.leagues.map((l) => (
                    <Link key={l.id} to={`/league/${l.id}`} className="flex min-h-11 items-center gap-3 bg-surface px-5 text-[13px] transition-colors duration-[160ms] hover:bg-raised">
                      <LeagueMark league={l} size={20} />
                      <span className="min-w-0 flex-1 truncate">{l.name}</span>
                      {l.type === 'Cup' && <span className="text-[11px] text-muted">Cúp</span>}
                      {!!l.live_count && <span className="flex items-center gap-1 text-[11px] font-semibold text-secondary"><span className="live-dot" aria-hidden="true" />{l.live_count}</span>}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
