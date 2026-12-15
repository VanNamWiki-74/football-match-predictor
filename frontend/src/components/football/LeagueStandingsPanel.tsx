import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChartNoAxesColumn } from 'lucide-react'
import { useLeagues, useStandings } from '../../api'
import { Card, CardTitle, Crest, ViewAll } from '../ui'

export default function LeagueStandingsPanel({ rows = 5 }: { rows?: number }) {
  const { data: all } = useLeagues()
  const leagues = all?.filter((l) => l.code !== 'INT')
  const [lid, setLid] = useState<number | null>(null)
  const leagueId = lid ?? leagues?.[0]?.id ?? 0
  const { data } = useStandings(leagueId, 'all')
  const cols = 'grid grid-cols-[22px_minmax(0,1fr)_28px_36px_30px] items-center gap-2.5'
  return (
    <Card className="p-5">
      <CardTitle title="Bảng xếp hạng" icon={ChartNoAxesColumn} right={<ViewAll to={`/league/${leagueId}`} />} />
      <div className="-mx-1 mb-3 flex overflow-x-auto border-b border-line-soft" role="tablist" aria-label="Chọn giải">
        {leagues?.map((l) => (
          <button key={l.id} type="button" role="tab" aria-selected={l.id === leagueId} onClick={() => setLid(l.id)} className={`tab min-h-10 px-2.5 text-[13px] ${l.id === leagueId ? 'tab-active' : ''}`}>
            {l.name}
          </button>
        ))}
      </div>
      <div className={`${cols} pb-2 text-[11px] text-muted`}>
        <span>#</span><span>Đội</span><span className="text-right">Tr</span><span className="text-right">HS</span><span className="text-right">Đ</span>
      </div>
      {data?.table.slice(0, rows).map((r) => (
        <Link key={r.team.id} to={`/team/${r.team.id}`} className={`${cols} -mx-2 rounded-lg border-t border-line-soft px-2 py-2 text-[13px] transition-colors duration-[160ms] hover:bg-raised`}>
          <span className="text-muted">{r.rank}</span>
          <span className="flex min-w-0 items-center gap-2"><Crest team={r.team} size={20} /><span className="truncate">{r.team.name}</span></span>
          <span className="text-right text-secondary">{r.played}</span>
          <span className="text-right text-secondary">{r.gd > 0 ? `+${r.gd}` : r.gd}</span>
          <strong className="text-right font-bold text-white">{r.points}</strong>
        </Link>
      ))}
    </Card>
  )
}
