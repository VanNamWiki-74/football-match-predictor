import { NavLink, Link } from 'react-router-dom'
import { useSystem } from '../api'

const NAV = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/live', label: 'Trực tiếp' },
  { to: '/league/1', label: 'Bảng xếp hạng' },
  { to: '/model', label: 'Mô hình AI' },
]

export default function Header() {
  const { data: sys } = useSystem()
  return (
    <header className="border-b border-line bg-bg">
      <div className="mx-auto flex min-h-[72px] max-w-[1440px] flex-wrap items-center gap-x-8 gap-y-3 px-6 py-3">
        <Link to="/" className="flex items-center gap-2.5">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6" aria-hidden="true">
            <circle cx="12" cy="12" r="10" /><path d="M12 7l4 3-1.5 4.5h-5L8 10z" />
            <path d="M12 2v5M16 10l5-1.5M14.5 14.5l3 4.5M9.5 14.5l-3 4.5M8 10L3 8.5" />
          </svg>
          <span className="font-display text-2xl font-extrabold tracking-tight">FootyLive</span>
        </Link>
        <nav aria-label="Điều hướng chính" className="flex flex-1 flex-wrap gap-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `inline-flex h-10 items-center rounded-lg px-3.5 text-sm font-semibold ${isActive ? 'bg-card text-white shadow-[inset_0_-2px_0_#fff]' : 'text-muted hover:text-white'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
        {sys?.demo_mode && (
          <span className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-muted" title="Chưa có API key: dữ liệu live là giả lập">
            Chế độ demo
          </span>
        )}
      </div>
    </header>
  )
}
