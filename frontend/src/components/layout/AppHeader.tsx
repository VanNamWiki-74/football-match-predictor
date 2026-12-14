import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { useLeagues, useSystem } from '../../api'
import headerBg from '../../assets/backgrounds/header-stadium.webp'
import Logo from './Logo'
import SearchBox from './SearchBox'
import { NAV } from './nav'

export default function AppHeader() {
  const { pathname } = useLocation()
  const { data: leagues } = useLeagues()
  const { data: sys } = useSystem()
  const [searchOpen, setSearchOpen] = useState(false)
  const ref = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const set = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <header
      ref={ref}
      className="sticky top-0 z-40 border-b border-line-soft bg-deep bg-cover bg-center"
      style={{ backgroundImage: `linear-gradient(rgba(7,7,7,.55), rgba(7,7,7,.75)), url(${headerBg})` }}
    >
      <div className="flex h-16 items-center gap-3 px-4 md:h-20 md:gap-6 md:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <div className="lg:justify-self-start"><Logo /></div>

        <nav aria-label="Điều hướng chính" className="hidden h-full items-stretch justify-self-center lg:flex">
          {NAV.map((n) => {
            const active = n.match(pathname)
            return (
              <Link
                key={n.label}
                to={n.to(leagues?.[0]?.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center gap-2 whitespace-nowrap px-2.5 text-[13px] font-semibold transition-colors duration-[160ms] xl:px-3.5 xl:text-sm ${active ? 'text-white' : 'text-secondary hover:text-white'}`}
              >
                <n.icon size={18} strokeWidth={1.8} aria-hidden="true" />
                {n.label}
                <span className={`absolute inset-x-2.5 bottom-0 h-0.5 rounded-full bg-white transition-opacity duration-[160ms] xl:inset-x-3.5 ${active ? 'opacity-100' : 'opacity-0'}`} />
              </Link>
            )
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-0 lg:justify-self-end">
          {sys?.demo_mode && (
            <span className="badge hidden xl:inline-flex" title="Chưa có API key: các trận đang diễn ra là dữ liệu mô phỏng">Dữ liệu demo</span>
          )}
          <div className="hidden w-[260px] min-[1400px]:block"><SearchBox /></div>
          <button type="button" className="icon-btn min-[1400px]:hidden" aria-label={searchOpen ? 'Đóng tìm kiếm' : 'Tìm kiếm'} aria-expanded={searchOpen} onClick={() => setSearchOpen((v) => !v)}>
            {searchOpen ? <X size={20} strokeWidth={1.8} /> : <Search size={20} strokeWidth={1.8} />}
          </button>
        </div>
      </div>

      <nav aria-label="Điều hướng chính (thu gọn)" className="overflow-x-auto border-t border-line-soft px-2 lg:hidden">
        <div className="mx-auto flex w-max">
        {NAV.map((n) => {
          const active = n.match(pathname)
          return (
            <Link key={n.label} to={n.to(leagues?.[0]?.id)} aria-current={active ? 'page' : undefined}
              className={`tab min-h-11 shrink-0 gap-2 px-3 text-[13px] ${active ? 'tab-active' : 'text-secondary'}`}>
              <n.icon size={16} strokeWidth={1.8} aria-hidden="true" />{n.label}
            </Link>
          )
        })}
        </div>
      </nav>

      {searchOpen && (
        <div className="border-t border-line-soft bg-deep px-4 py-3 md:px-6 min-[1400px]:hidden">
          <div className="mx-auto max-w-[560px]"><SearchBox autoFocus /></div>
        </div>
      )}
    </header>
  )
}
