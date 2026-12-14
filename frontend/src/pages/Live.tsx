import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useDayMatches, useLiveChannel } from '../api'
import { isoDay, matchLink } from '../lib'
import { Crest, ErrorBox, LeagueMark, Loading, MatchStatus, PageHeading, ProbBar } from '../components/ui'

export default function LivePage() {
  const { data, error, isLoading } = useDayMatches(isoDay(new Date()))
  useLiveChannel('/ws/live', [['matches']])
  const live = data?.groups.flatMap((g) => g.matches).filter((m) => m.status === 'live') ?? []

  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      <PageHeading title="Đang diễn ra" sub="Tỉ số và diễn biến cập nhật tự động, không cần tải lại trang." />
      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && !live.length && <div className="card p-10 text-center text-secondary">Hiện không có trận nào đang diễn ra.</div>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-4">
        {live.map((m) => (
          <Link key={m.id} to={matchLink(m)} className="card group flex flex-col gap-4 p-5 transition-colors duration-[160ms] hover:border-[#3a3a3a] hover:bg-raised">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-2 text-muted"><LeagueMark league={m.league} size={20} /><span className="truncate">{m.league.name}</span></span>
              <span className="badge"><MatchStatus m={m} /></span>
            </div>
            {(['home', 'away'] as const).map((s) => (
              <div key={s} className="flex items-center gap-3">
                <Crest team={m[s]} size={32} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{m[s].name}</span>
                <span className="text-[26px] font-bold leading-none">{m.score[s]}</span>
              </div>
            ))}
            {m.prediction && <div className="border-t border-line-soft pt-3"><p className="sub mb-1.5">Dự đoán trước trận</p><ProbBar p={m.prediction} labels /></div>}
            <span className="link-more self-end group-hover:text-white">Xem diễn biến<ChevronRight size={14} strokeWidth={2} aria-hidden="true" /></span>
          </Link>
        ))}
      </div>
    </div>
  )
}
