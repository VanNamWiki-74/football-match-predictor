import { CalendarDays, ChartNoAxesColumn, ChartPie, House, Newspaper, Radio, type LucideIcon } from 'lucide-react'

export interface NavItem { label: string; icon: LucideIcon; to: (firstLeagueId: number | undefined) => string; match: (path: string) => boolean }

export const NAV: NavItem[] = [
  { label: 'Trang chủ', icon: House, to: () => '/', match: (p) => p === '/' },
  { label: 'Trực tiếp', icon: Radio, to: () => '/live', match: (p) => p.startsWith('/live') },
  { label: 'Lịch thi đấu', icon: CalendarDays, to: () => '/fixtures', match: (p) => p.startsWith('/fixtures') },
  { label: 'Bảng xếp hạng', icon: ChartNoAxesColumn, to: (id) => `/league/${id ?? 1}`, match: (p) => p.startsWith('/league') },
  { label: 'Nhận định', icon: Newspaper, to: () => '/news', match: (p) => p.startsWith('/news') },
  { label: 'Mô hình AI', icon: ChartPie, to: () => '/model', match: (p) => p.startsWith('/model') },
]
