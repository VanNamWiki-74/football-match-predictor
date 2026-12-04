import { Link } from 'react-router-dom'
import { useDayMatches, useLiveChannel } from '../api'
import { isoDay, matchLink, statusLabel } from '../lib'
import { Crest, ErrorBox, Loading, ProbBar } from '../components/ui'

export default function LivePage() {
  const { data, error, isLoading } = useDayMatches(isoDay(new Date()))
  useLiveChannel('/ws/live', [['matches']])
  const live = data?.groups.flatMap((g) => g.matches).filter((m) => m.status === 'live') ?? []

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 pb-12 pt-6">
      <div>
        <h1 className="font-display text-4xl font-extrabold">Đang diễn ra</h1>
        <p className="sub mt-2 text-sm">Tỉ số và diễn biến cập nhật tự động.</p>
      </div>
      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      {data && !live.length && <div className="card p-10 text-center text-muted">Hiện không có trận nào đang diễn ra.</div>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-4">
        {live.map((m) => (
          <Link key={m.id} to={matchLink(m)} className="card flex flex-col gap-4 p-5 hover:border-neutral-500">
            <div className="flex justify-between text-xs font-semibold text-muted">
              <span>{m.league.name}</span>
              <span className="flex items-center gap-1.5 font-bold text-live"><span className="live-dot" />{statusLabel(m)}</span>
            </div>
            {(['home', 'away'] as const).map((s) => (
              <div key={s} className="flex items-center gap-3">
                <Crest team={m[s]} size={32} />
                <span className="flex-1 font-semibold">{m[s].name}</span>
                <span className="font-display text-3xl font-extrabold">{m.score[s]}</span>
              </div>
            ))}
            {m.prediction && <div><p className="sub mb-1.5">Dự đoán trước trận</p><ProbBar p={m.prediction} labels /></div>}
          </Link>
        ))}
      </div>
    </div>
  )
}
