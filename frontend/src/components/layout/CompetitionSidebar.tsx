import { Link, useLocation } from 'react-router-dom'
import { List, Trophy } from 'lucide-react'
import { useLeagues } from '../../api'
import { LeagueMark } from '../ui'

export default function CompetitionSidebar({ layout = 'vertical' }: { layout?: 'vertical' | 'strip' }) {
  const { pathname } = useLocation()
  const { data: leagues } = useLeagues()
  const items = [
    { key: 'all', to: '/', label: 'Trang chủ', active: pathname === '/', mark: <Trophy size={20} strokeWidth={1.8} aria-hidden="true" />, live: 0 },
    ...(leagues ?? []).map((l) => ({
      key: String(l.id), to: `/league/${l.id}`, label: l.name.length <= 4 ? `${l.name} ${l.country}` : l.name, active: pathname === `/league/${l.id}`,
      mark: <LeagueMark league={l} size={20} />, live: l.live_count ?? 0,
    })),
    { key: 'more', to: '/leagues', label: 'Xem tất cả giải đấu', active: pathname === '/leagues', mark: <List size={20} strokeWidth={1.8} aria-hidden="true" />, live: 0 },
  ]

  if (layout === 'strip') {
    return (
      <nav aria-label="Giải đấu" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {items.map((it) => (
          <Link key={it.key} to={it.to} aria-current={it.active ? 'page' : undefined}
            className={`flex min-h-10 shrink-0 items-center gap-2 rounded-[10px] border px-3 text-[13px] font-medium ${it.active ? 'border-line bg-hover text-white' : 'border-line-soft bg-surface text-secondary'}`}>
            {it.mark}{it.label}
          </Link>
        ))}
      </nav>
    )
  }

  return (
    <nav aria-label="Giải đấu" className="flex flex-col gap-1">
      {items.map((it) => (
        <Link key={it.key} to={it.to} aria-current={it.active ? 'page' : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[13px] font-medium transition-colors duration-[160ms] ${it.active ? 'bg-hover text-white' : 'text-secondary hover:bg-raised hover:text-white'}`}>
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center">{it.mark}</span>
          <span className="min-w-0 flex-1 truncate">{it.label}</span>
          {!!it.live && (
            <span className="flex items-center gap-1 text-[11px] font-semibold text-secondary" aria-label={`${it.live} trận đang diễn ra`}>
              <span className="live-dot" aria-hidden="true" />{it.live}
            </span>
          )}
        </Link>
      ))}
    </nav>
  )
}
