import type { MatchSummary, Result } from './types'

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

export const pct = (p: number) => Math.round(p * 100)
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
export const fmtShortDate = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
export const weekday = (d: Date) => WEEKDAYS[d.getDay()]

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return isoDay(new Date(y, m - 1, d + n))
}
export const dayLabel = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const today = isoDay(new Date())
  const prefix = day === today ? 'Hôm nay' : day === addDays(today, 1) ? 'Ngày mai' : day === addDays(today, -1) ? 'Hôm qua' : weekday(date)
  return `${prefix}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

export const RESULT_VI: Record<Result, string> = { W: 'T', D: 'H', L: 'B' }

export function statusLabel(m: MatchSummary): string {
  if (m.status === 'live') {
    if (m.status_short === 'HT') return 'Nghỉ'
    return `${m.minute ?? ''}'`
  }
  if (m.status === 'finished') return 'KT'
  if (m.status === 'postponed') return 'Hoãn'
  return fmtTime(m.kickoff)
}

export function matchLink(m: MatchSummary) {
  return `/match/${m.id}`
}

export function relTime(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  if (min < 1) return 'Vừa xong'
  if (min < 60) return `${min} phút trước`
  if (min < 60 * 24) return `${Math.round(min / 60)} giờ trước`
  return `${Math.round(min / 1440)} ngày trước`
}
