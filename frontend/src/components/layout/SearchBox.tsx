import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useSearch } from '../../api'
import { Crest, LeagueMark } from '../ui'

export default function SearchBox({ autoFocus = false }: { autoFocus?: boolean }) {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const listId = useId()
  const { pathname } = useLocation()
  const { data, isFetching } = useSearch(q)

  useEffect(() => {
    const t = window.setTimeout(() => setQ(text), 250)
    return () => window.clearTimeout(t)
  }, [text])

  useEffect(() => {
    setOpen(false)
    setText('')
  }, [pathname])

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const show = open && q.trim().length >= 2
  const empty = data && !data.teams.length && !data.leagues.length

  return (
    <div ref={box} className="relative w-full" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <label className="relative block">
        <span className="sr-only">Tìm đội bóng hoặc giải đấu</span>
        <Search size={16} strokeWidth={2} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={text}
          autoFocus={autoFocus}
          onChange={(e) => { setText(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          placeholder="Tìm đội bóng, giải đấu…"
          aria-controls={listId}
          aria-expanded={show}
          className="field h-10 w-full bg-raised pl-9"
        />
      </label>
      {show && (
        <div id={listId} className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-line bg-raised py-1.5 shadow-[0_8px_24px_rgba(0,0,0,.45)]">
          {isFetching && !data && <p className="px-3.5 py-2.5 text-[13px] text-muted">Đang tìm…</p>}
          {empty && <p className="px-3.5 py-2.5 text-[13px] text-muted">Không tìm thấy “{q}”.</p>}
          {!!data?.leagues.length && <p className="px-3.5 pb-1 pt-1.5 text-[11px] font-semibold text-muted">Giải đấu</p>}
          {data?.leagues.map((l) => (
            <Link key={`l${l.id}`} to={`/league/${l.id}`} className="flex min-h-10 items-center gap-2.5 px-3.5 text-[13px] hover:bg-hover">
              <LeagueMark league={l} />{l.name}<span className="ml-auto text-xs text-muted">{l.country}</span>
            </Link>
          ))}
          {!!data?.teams.length && <p className="px-3.5 pb-1 pt-1.5 text-[11px] font-semibold text-muted">Đội bóng</p>}
          {data?.teams.map((t) => (
            <Link key={`t${t.id}`} to={`/team/${t.id}`} className="flex min-h-10 items-center gap-2.5 px-3.5 text-[13px] hover:bg-hover">
              <Crest team={t} size={22} />{t.name}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
