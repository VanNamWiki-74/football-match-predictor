import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useNews } from '../api'
import { fmtShortDate, fmtTime, matchLink, relTime } from '../lib'
import { ErrorBox, LeagueMark, Loading, PageHeading } from '../components/ui'
import PreviewThumb from '../components/football/PreviewThumb'

export default function NewsPage() {
  const { data, error, isLoading } = useNews(30)
  return (
    <div className="flex flex-col gap-5 md:gap-[22px]">
      <PageHeading title="Nhận định trước trận" sub="Bài phân tích được hệ thống tạo tự động từ dữ liệu thống kê và kết quả dự đoán của mô hình." />
      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data?.length === 0 && <div className="card p-10 text-center text-secondary">Chưa có bài nhận định nào.</div>}
      <div className="grid gap-4 xl:grid-cols-2">
        {data?.map((n) => (
          <Link key={n.id} to={matchLink(n.match)} className="card group flex gap-4 p-4 transition-colors duration-[160ms] hover:border-[#3a3a3a] hover:bg-raised md:p-5">
            <PreviewThumb m={n.match} className="h-20 w-[120px] md:h-24 md:w-[150px]" />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex items-center gap-2 text-xs text-muted"><LeagueMark league={n.match.league} size={16} />{n.match.league.name} · {fmtShortDate(n.match.kickoff)} {fmtTime(n.match.kickoff)}</span>
              <span className="text-[15px] font-semibold leading-snug">{n.title}</span>
              <span className="line-clamp-2 text-[13px] leading-relaxed text-secondary">{n.excerpt}</span>
              <span className="mt-auto flex items-center justify-between pt-1 text-xs text-muted">
                {relTime(n.created_at)}
                <span className="link-more group-hover:text-white">Đọc bài<ChevronRight size={14} strokeWidth={2} aria-hidden="true" /></span>
              </span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
